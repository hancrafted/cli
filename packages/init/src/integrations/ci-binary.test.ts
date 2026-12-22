import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Answers, CiBinary, IntegrationId } from '../plan/plan.types.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const BINARY: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

const MODULES: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation', 'github-ci', 'nightly', 'eval-manual'];

const RUNNER_TEMP = '${{ runner.temp }}';

const SETUP_BUN_PIN = /^oven-sh\/setup-bun@[0-9a-f]{40}$/;

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  shell?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

interface Job {
  needs?: string | string[];
  steps: Step[];
}

interface Workflow {
  jobs: Record<string, Job>;
}

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-ci-binary-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function generate(ciBinary: CiBinary | undefined, integrations: IntegrationId[] = MODULES): Promise<void> {
  const answers: Answers = { integrations, ...(ciBinary === undefined ? {} : { ciBinary }) };
  const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
  await runHarness(ports, answers, { cwd, facts: GREENFIELD });
}

const text = (file: string): string => readFileSync(join(cwd, '.github/workflows', file), 'utf8');

const flow = (file: string): Workflow => parse(text(file)) as Workflow;

const needsList = (job: Job | undefined): string[] => [job?.needs ?? []].flat();

const CONSUMERS: Record<string, string[]> = {
  'ci.yml': ['changes', 'static', 'unit', 'build'],
  'nightly.yml': ['slow', 'mutation'],
  'eval.yml': ['eval'],
};

const overrideOf = (steps: Step[]): string =>
  String(steps.find((step) => step.name === 'Install hancrafted')?.env?.HANCRAFTED_BINARY);

function jobProblems(id: string, job: Job | undefined): string[] {
  const steps = job?.steps ?? [];
  const download = steps.find((step) => step.uses?.startsWith('actions/download-artifact@'));
  const checks: [string, boolean][] = [
    [`${id} does not need binary`, needsList(job).includes('binary')],
    [`${id} does not download the artifact`, download?.with?.name === 'hancrafted-binary'],
    [`${id} sets no HANCRAFTED_BINARY`, overrideOf(steps).endsWith('/hancrafted-linux-x64')],
    [`${id} downloads the release`, !JSON.stringify(job).includes('releases/download')],
  ];
  return checks.filter(([, ok]) => !ok).map(([problem]) => problem);
}

const wiringProblems = (file: string, workflow: Workflow): string[] =>
  (CONSUMERS[file] ?? []).flatMap((id) => jobProblems(id, workflow.jobs[id]));

interface InstallRun {
  code: number | null;
  installed: string | undefined;
  executable: boolean;
  path: string;
}

function installFromArtifact(binaryFile: string, withFile: boolean): InstallRun {
  const install = flow('ci.yml').jobs.static.steps.find((step) => step.name === 'Install hancrafted')!;
  const runner = join(cwd, 'runner');
  mkdirSync(join(runner, 'hancrafted-binary'), { recursive: true });
  if (withFile) writeFileSync(join(runner, 'hancrafted-binary', binaryFile), 'built-bytes', { mode: 0o644 });
  writeFileSync(join(cwd, 'install.cjs'), install.run!);
  writeFileSync(join(cwd, 'github-path'), '');
  const override = install.env!.HANCRAFTED_BINARY.replace('${{ runner.temp }}', runner);
  const result = spawnSync('node', [join(cwd, 'install.cjs')], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      RUNNER_TEMP: runner,
      GITHUB_PATH: join(cwd, 'github-path'),
      HANCRAFTED_BINARY: override,
    },
  });
  const installed = join(runner, 'hancrafted');
  let executable = true;
  try {
    accessSync(installed, constants.X_OK);
  } catch {
    executable = false;
  }
  return {
    code: result.status,
    installed: existsSync(installed) ? readFileSync(installed, 'utf8') : undefined,
    executable,
    path: readFileSync(join(cwd, 'github-path'), 'utf8'),
  };
}

const RELEASE_URL = 'https://github.com/hancrafted/cli/releases/download';

const LINUX_ASSET = 'hancrafted-linux-x64';

const sumOf = (bytes: string): string => createHash('sha256').update(bytes).digest('hex');

const RETRY_WAITS = '[2000, 5000, 15000]';

const RECORDED_WAITS = `const later = globalThis.setTimeout;
globalThis.setTimeout = (run, wait, ...args) => {
  if (!${RETRY_WAITS}.includes(wait)) return later(run, wait, ...args);
  console.log('waited ' + wait);
  return later(run, 0);
};
`;

const ATTEMPT_LIMIT = 'AbortSignal.timeout(90000)';

type Trouble = number | 'none' | 'reset' | 'cut' | 'stalled';

interface PublishedRelease {
  binary: string | undefined;
  sumFile: string | undefined;
  troubles?: readonly Trouble[];
  alwaysTrouble?: Trouble;
  attemptLimit?: string;
}

interface ReleaseInstall {
  code: number | null;
  stdout: string;
  stderr: string;
  requests: string[];
  waits: number[];
  origin: string;
  installed: string | undefined;
  path: string;
}

function serveTrouble(trouble: Exclude<Trouble, 'none'>, response: ServerResponse): void {
  if (trouble === 'stalled') return;
  if (trouble === 'reset') {
    response.socket?.destroy();
    return;
  }
  if (trouble === 'cut') {
    response.writeHead(200, { 'content-length': '100' });
    response.write('part', () => response.socket?.destroy());
    return;
  }
  response.statusCode = trouble;
  response.end('trouble');
}

function serveAsset(body: string | undefined, response: ServerResponse): void {
  response.statusCode = body === undefined ? 404 : 200;
  response.end(body ?? 'not found');
}

async function installFromRelease(release: PublishedRelease): Promise<ReleaseInstall> {
  await generate(undefined, ['github-ci']);
  const install = flow('ci.yml').jobs.static.steps.find((step) => step.name === 'Install hancrafted')!;
  expect(install.run).toContain(RELEASE_URL);
  const { hancraftedVersion } = JSON.parse(readFileSync(join(cwd, 'harness.config.json'), 'utf8')) as {
    hancraftedVersion: string;
  };
  const assetPath = `/v${hancraftedVersion}/${LINUX_ASSET}`;
  const served: Record<string, string | undefined> = {
    [assetPath]: release.binary,
    [`${assetPath}.sha256`]: release.sumFile,
  };
  const troubles = [...(release.troubles ?? [])];
  const requests: string[] = [];
  const server = createServer(({ url = '' }, response) => {
    requests.push(url);
    const trouble = troubles.shift() ?? release.alwaysTrouble ?? 'none';
    if (trouble === 'none') serveAsset(served[url], response);
    else serveTrouble(trouble, response);
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  const { port } = server.address() as AddressInfo;
  const runner = join(cwd, 'runner');
  mkdirSync(runner, { recursive: true });
  const origin = `http://127.0.0.1:${port}`;
  const script = install
    .run!.replace(RELEASE_URL, origin)
    .replace(ATTEMPT_LIMIT, release.attemptLimit ?? ATTEMPT_LIMIT);
  writeFileSync(join(cwd, 'install.cjs'), RECORDED_WAITS + script);
  writeFileSync(join(cwd, 'github-path'), '');
  const child = spawn('node', [join(cwd, 'install.cjs')], {
    cwd,
    env: { PATH: process.env.PATH ?? '', RUNNER_TEMP: runner, GITHUB_PATH: join(cwd, 'github-path') },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const code = await new Promise<number | null>((closed) => child.on('close', closed));
  server.closeAllConnections();
  await new Promise<void>((stopped) => server.close(() => stopped()));
  const installed = join(runner, 'hancrafted');
  return {
    code,
    stdout,
    stderr,
    requests,
    waits: [...stdout.matchAll(/^waited (\d+)$/gm)].map((match) => Number(match[1])),
    origin,
    installed: existsSync(installed) ? readFileSync(installed, 'utf8') : undefined,
    path: readFileSync(join(cwd, 'github-path'), 'utf8'),
  };
}

const RECOVERABLE: [string, Trouble, string][] = [
  ['a closed connection', 'reset', 'UND_ERR_SOCKET: other side closed'],
  ['a download cut off halfway', 'cut', 'UND_ERR_SOCKET'],
  ['HTTP 429', 429, 'HTTP 429'],
  ['HTTP 500', 500, 'HTTP 500'],
  ['HTTP 503', 503, 'HTTP 503'],
];

const goodRelease = (binary = 'release-bytes'): PublishedRelease => ({
  binary,
  sumFile: `${sumOf(binary)}  ${LINUX_ASSET}\n`,
});

describe('success cases', () => {
  describe('ciBinary', () => {
    it('builds the binary in a binary job: node, bun pinned by commit SHA, the command, an uploaded artifact', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const steps = flow('ci.yml').jobs.binary.steps;
      // ASSERT
      const bun = steps.find((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
      expect(bun?.uses).toMatch(SETUP_BUN_PIN);
      expect(bun?.with?.['bun-version']).toBe('1.3.14');
      expect(steps.some((step) => step.run === BINARY.command)).toBe(true);
      const upload = steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
      expect(upload?.with).toMatchObject({
        name: 'hancrafted-binary',
        path: BINARY.path,
        'if-no-files-found': 'error',
        overwrite: true,
      });
      expect(steps.indexOf(upload!)).toBeGreaterThan(steps.findIndex((step) => step.run === BINARY.command));
    });

    it('sets up the pinned bun in the build job before verify build runs the bun build steps', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const steps = flow('ci.yml').jobs.build.steps;
      // ASSERT
      const bun = steps.findIndex((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
      const verify = steps.findIndex((step) => step.run === 'hancrafted verify build');
      expect(steps[bun]?.uses).toMatch(SETUP_BUN_PIN);
      expect(steps[bun]?.with?.['bun-version']).toBe('1.3.14');
      expect(verify).toBeGreaterThan(bun);
      expect(bun).toBeGreaterThan(steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@')));
    });

    it('sets up bun in the binary and build jobs only', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const withBun = Object.entries(flow('ci.yml').jobs)
        .filter(([, job]) => job.steps.some((step) => step.uses?.startsWith('oven-sh/setup-bun@')))
        .map(([id]) => id);
      // ASSERT
      expect(withBun).toEqual(['binary', 'build']);
    });

    it.each(Object.keys(CONSUMERS))(
      'downloads the artifact into the directory the HANCRAFTED_BINARY file sits in (%s)',
      async (file) => {
        // ARRANGE
        await generate(BINARY);
        const workflow = flow(file);
        // ACT
        const pairs = (CONSUMERS[file] ?? []).map((id) => {
          const steps = workflow.jobs[id].steps;
          const download = steps.find((step) => step.uses?.startsWith('actions/download-artifact@'));
          return [download?.with?.path, overrideOf(steps).replace(/\/[^/]*$/, '')];
        });
        // ASSERT
        expect(pairs.length).toBeGreaterThan(0);
        for (const [downloadPath, overrideDirectory] of pairs) expect(downloadPath).toBe(overrideDirectory);
      },
    );

    it.each(Object.keys(CONSUMERS))('feeds %s from the artifact and downloads no release', async (file) => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const problems = wiringProblems(file, flow(file));
      // ASSERT
      expect(problems).toEqual([]);
      expect(text(file)).not.toContain('releases/download');
    });

    it('makes the nightly report wait for the binary job so a failed build files an issue', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const needs = needsList(flow('nightly.yml').jobs.report);
      // ASSERT
      expect(needs).toEqual(['binary', 'slow', 'mutation']);
    });

    it('installs the downloaded file as an executable hancrafted on the path', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const run = installFromArtifact('hancrafted-linux-x64', true);
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe('built-bytes');
      expect(run.executable).toBe(true);
      expect(run.path).toContain('runner');
    });

    it('installs the release asset after its published sum matches the downloaded bytes', async () => {
      // ARRANGE
      const binary = 'release-bytes';
      const release = { binary, sumFile: `${sumOf(binary)}  ${LINUX_ASSET}\n` };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe(binary);
      expect(run.path).toContain('runner');
      expect(run.requests).toHaveLength(2);
      expect(run.stdout).not.toContain('::warning::');
    });

    it.each(RECOVERABLE)(
      'tries again after %s, warns with the address and the cause, and installs',
      async (_what, trouble, cause) => {
        // ARRANGE
        const release = { ...goodRelease(), troubles: [trouble] };
        // ACT
        const run = await installFromRelease(release);
        // ASSERT
        const warnings = run.stdout.split('\n').filter((line) => line.startsWith('::warning::'));
        expect(run.code).toBe(0);
        expect(run.installed).toBe('release-bytes');
        expect(run.requests).toHaveLength(3);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain(`${run.origin}${run.requests[0]}`);
        expect(warnings[0]).toContain(cause);
        expect(warnings[0]).not.toContain('re-run the job');
        expect(warnings[0]).toContain('Trying again in 2 s.');
        expect(run.stderr).not.toContain('::error::');
      },
    );

    it('tries the sum again too, without downloading the binary twice', async () => {
      // ARRANGE
      const release: PublishedRelease = { ...goodRelease(), troubles: ['none', 503] };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect([run.code, run.installed]).toEqual([0, 'release-bytes']);
      expect(run.requests.map((url) => url.endsWith('.sha256'))).toEqual([false, true, true]);
    });

    it('waits 2, 5 and 15 seconds between its four attempts of at most 90 seconds in every workflow that downloads the release', async () => {
      // ARRANGE
      await generate(undefined);
      // ACT
      const installs = Object.keys(CONSUMERS)
        .flatMap((file) => Object.values(flow(file).jobs))
        .flatMap((job) => job.steps)
        .filter((step) => step.name === 'Install hancrafted');
      // ASSERT
      expect(installs.length).toBeGreaterThan(0);
      for (const install of installs) {
        expect(install.run).toContain(RETRY_WAITS);
        expect(install.run).toContain(ATTEMPT_LIMIT);
      }
    });
  });
});

describe('failure cases', () => {
  describe('ciBinary', () => {
    it.each([
      ['the needs edge', (job: Job) => delete job.needs, 'static does not need binary'],
      [
        'the artifact download',
        (job: Job) => (job.steps = job.steps.filter((step) => !step.uses?.startsWith('actions/download-artifact@'))),
        'static does not download the artifact',
      ],
      [
        'the HANCRAFTED_BINARY env',
        (job: Job) => delete job.steps.find((step) => step.name === 'Install hancrafted')!.env,
        'static sets no HANCRAFTED_BINARY',
      ],
    ])('reports a ci.yml edit that drops %s', async (_what, edit, problem) => {
      // ARRANGE
      await generate(BINARY);
      const workflow = flow('ci.yml');
      edit(workflow.jobs.static);
      // ACT
      const problems = wiringProblems('ci.yml', workflow);
      // ASSERT
      expect(problems).toContain(problem);
    });

    it('fails the install step when the artifact holds no binary', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const run = installFromArtifact('hancrafted-linux-x64', false);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.installed).toBeUndefined();
    });

    it('exits 1 with the asset, the expected and the actual sum and writes no binary when the sum differs', async () => {
      // ARRANGE
      const binary = 'replaced-bytes';
      const published = sumOf('the bytes the release was built from');
      const release = { binary, sumFile: `${published}  ${LINUX_ASSET}\n` };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.stderr).toContain('::error::');
      expect(run.stderr).toContain(LINUX_ASSET);
      expect(run.stderr).toContain(published);
      expect(run.stderr).toContain(sumOf(binary));
      expect(run.installed).toBeUndefined();
      expect(run.path).toBe('');
    });

    it('exits 1 and writes no binary when the release has no sum file', async () => {
      // ARRANGE
      const release = { binary: 'release-bytes', sumFile: undefined };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.stderr).toContain('::error::');
      expect(run.installed).toBeUndefined();
      expect(run.path).toBe('');
    });

    it('says the release publishes no sum and never advises bypassing the check when the sum file is missing', async () => {
      // ARRANGE
      const release = { binary: 'release-bytes', sumFile: undefined };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.stderr).toContain(`publishes no sha256 sum for ${LINUX_ASSET}`);
      expect(run.stderr).toContain('Do not bypass the check');
      expect(run.stderr).not.toContain('HANCRAFTED_BINARY');
      expect(run.stderr).not.toContain('ciBinary');
    });

    it.each([503, 429])(
      'says HTTP %i is an outage or a rate limit to re-run, not a missing release',
      async (status) => {
        // ARRANGE
        const release = { ...goodRelease(), alwaysTrouble: status };
        // ACT
        const run = await installFromRelease(release);
        // ASSERT
        expect(run.code).toBe(1);
        expect(run.stderr).toContain(`GitHub answered HTTP ${status}`);
        expect(run.stderr).toContain('re-run the job');
        expect(run.stderr).not.toContain('must name a published hancrafted release');
        expect(run.installed).toBeUndefined();
        expect(run.requests).toHaveLength(4);
      },
    );

    it.each(['reset', 'cut'] as const)(
      'gives up on a network error (%s) after four attempts and names the address and the cause',
      async (trouble) => {
        // ARRANGE
        const release = { ...goodRelease(), alwaysTrouble: trouble };
        // ACT
        const run = await installFromRelease(release);
        // ASSERT
        expect(run.code).toBe(1);
        expect(run.requests).toHaveLength(4);
        expect(run.stderr).toContain(`::error::The download of ${run.origin}${run.requests[0]} failed`);
        expect(run.stderr).toContain('UND_ERR_SOCKET');
        expect(run.stderr).toContain('Gave up after 4 attempts: re-run the job.');
        expect(run.installed).toBeUndefined();
        expect(run.path).toBe('');
      },
    );

    it('gives up on a server that accepts and never answers, instead of outliving the job', async () => {
      // ARRANGE
      const release: PublishedRelease = {
        ...goodRelease(),
        alwaysTrouble: 'stalled',
        attemptLimit: 'AbortSignal.timeout(1000)',
      };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.requests).toHaveLength(4);
      expect(run.stderr).toContain('(TimeoutError)');
      expect(run.installed).toBeUndefined();
    });

    it.each([
      ['a cause with a code and no message', "{ code: 'ETIMEDOUT', message: '' }", 'fetch failed (ETIMEDOUT)'],
      [
        'a cause whose message holds line breaks, as OpenSSL writes them',
        "{ code: 'EPROTO', message: 'wrong version\\nnumber\\n' }",
        'fetch failed (EPROTO: wrong version number)',
      ],
    ])('prints one line that names %s', async (_what, cause, expected) => {
      // ARRANGE
      await generate(undefined, ['github-ci']);
      const install = flow('ci.yml').jobs.static.steps.find((step) => step.name === 'Install hancrafted')!;
      const failing = `globalThis.fetch = async () => { throw new TypeError('fetch failed', { cause: ${cause} }); };\n`;
      writeFileSync(join(cwd, 'install.cjs'), RECORDED_WAITS + failing + install.run!);
      // ACT
      const run = spawnSync('node', [join(cwd, 'install.cjs')], {
        cwd,
        encoding: 'utf8',
        env: { PATH: process.env.PATH ?? '', RUNNER_TEMP: cwd, GITHUB_PATH: join(cwd, 'github-path') },
      });
      // ASSERT
      const lines = run.stderr.trimEnd().split('\n');
      expect(run.status).toBe(1);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(RELEASE_URL);
      expect(lines[0]).toContain(expected);
      expect(lines[0]).toContain('re-run the job');
    });

    it('does not retry a missing asset or a sum that differs', async () => {
      // ARRANGE
      const missing = { binary: undefined, sumFile: undefined };
      const differs = { binary: 'replaced-bytes', sumFile: sumOf('other bytes') };
      // ACT
      const requests = [(await installFromRelease(missing)).requests, (await installFromRelease(differs)).requests];
      // ASSERT
      expect(requests.map((made) => made.length)).toEqual([1, 2]);
    });

    it('names hancraftedVersion and ciBinary and no internal unit when the binary asset is missing', async () => {
      // ARRANGE
      const release = { binary: undefined, sumFile: undefined };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.stderr).toContain(`has no release asset at`);
      expect(run.stderr).toContain('hancraftedVersion in harness.config.json must name a published hancrafted release');
      expect(run.stderr).toContain('ciBinary');
      expect(run.stderr).not.toContain('U7');
      expect(run.stderr).not.toContain('until a release exists');
      expect(run.installed).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('ciBinary', () => {
    it('keeps a command with quotes, a colon and a hash intact and names the artifact file by its basename in a subfolder', async () => {
      // ARRANGE
      const binary: CiBinary = { command: "echo 'it''s: done' # && npm run b", path: 'out/bin/tool' };
      // ACT
      await generate(binary);
      // ASSERT
      const workflow = flow('ci.yml');
      expect(workflow.jobs.binary.steps.some((step) => step.run === binary.command)).toBe(true);
      const install = workflow.jobs.static.steps.find((step) => step.name === 'Install hancrafted');
      expect(install?.env?.HANCRAFTED_BINARY).toBe('${{ runner.temp }}/hancrafted-binary/tool');
    });

    it.each([
      ['a colon and a space', 'dist/a: b'],
      ['a space and a hash', 'dist/a #b'],
      ['a quote', "dist/it's"],
    ])('renders valid YAML in every workflow for a path with %s', async (_what, path) => {
      // ARRANGE
      const binary: CiBinary = { command: 'npm run b', path };
      // ACT
      await generate(binary);
      // ASSERT
      for (const file of Object.keys(CONSUMERS)) {
        const workflow = flow(file);
        const id = CONSUMERS[file][0];
        expect(overrideOf(workflow.jobs[id].steps)).toBe(`${RUNNER_TEMP}/hancrafted-binary/${path.split('/').at(-1)}`);
      }
      const upload = flow('ci.yml').jobs.binary.steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
      expect(upload?.with?.path).toBe(path);
    });

    it('sets up bun in no job when ciBinary is not set', async () => {
      // ARRANGE
      await generate(undefined);
      // ACT
      const workflow = text('ci.yml');
      // ASSERT
      expect(Object.keys(flow('ci.yml').jobs)).toEqual(['changes', 'static', 'unit', 'build', 'gate']);
      expect(workflow).not.toContain('oven-sh/setup-bun@');
    });

    it('renders no binary job in a workflow whose module is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['github-ci'];
      // ACT
      await generate(BINARY, integrations);
      // ASSERT
      expect(existsSync(join(cwd, '.github/workflows/nightly.yml'))).toBe(false);
      expect(Object.keys(flow('ci.yml').jobs)).toEqual(['binary', 'changes', 'static', 'unit', 'build', 'gate']);
    });

    it.each([
      ['an empty sum file', ''],
      ['a sum file that holds no sum', 'not-a-sum\n'],
      ['a sum that is too short', 'abc123  hancrafted-linux-x64\n'],
    ])('exits 1 and writes no binary for %s', async (_what, sumFile) => {
      // ARRANGE
      const release = { binary: 'release-bytes', sumFile };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.installed).toBeUndefined();
    });

    it('installs when only the fourth and last attempt is answered', async () => {
      // ARRANGE
      const release: PublishedRelease = { ...goodRelease(), troubles: [503, 'reset', 429] };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect([run.code, run.requests.length, run.installed]).toEqual([0, 5, 'release-bytes']);
      expect(run.waits).toEqual([2000, 5000, 15_000]);
    });

    it('accepts an upper-case published sum and a sum with no file name', async () => {
      // ARRANGE
      const binary = 'release-bytes';
      const release = { binary, sumFile: sumOf(binary).toUpperCase() };
      // ACT
      const run = await installFromRelease(release);
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe(binary);
    });
  });
});
