import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sourceTreeRoot } from '@hancrafted/host';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ACTION_PINS } from './action-pins.pure.ts';

const ROOT = sourceTreeRoot();

const readRoot = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

interface Job {
  'runs-on'?: string;
  needs?: string | string[];
  permissions?: Record<string, string>;
  steps: Step[];
}

interface Workflow {
  on?: unknown;
  permissions?: unknown;
  concurrency?: unknown;
  jobs: Record<string, Job>;
}

const releaseText = readRoot('.github/workflows/release.yml');

const workflow = parse(releaseText) as Workflow;

const needsOf = (job: Job): string[] => [job.needs ?? []].flat();

const stepNamed = (job: Job, name: string): Step => job.steps.find((step) => step.name === name)!;

const stepRunning = (job: Job, fragment: string): Step => job.steps.find((step) => step.run?.includes(fragment))!;

const stepUsing = (job: Job, action: string): Step => job.steps.find((step) => step.uses?.startsWith(`${action}@`))!;

const runsOf = (job: Job): string => job.steps.flatMap((step) => step.run ?? []).join('\n');

const sourceVersion = (): string =>
  /HANCRAFTED_VERSION = '([^']+)'/.exec(readRoot('packages/cli/src/lib/version.pure.ts'))![1];

const TAG_CHECK = 'Check the tag names this version';

const TAG_FROM_REF = '${{ github.ref_name }}';

function checkTag(tag: string): number | null {
  const step = stepNamed(workflow.jobs.verify, TAG_CHECK);
  return spawnSync('bash', ['-e', '-c', step.run!], { cwd: ROOT, env: { PATH: process.env.PATH ?? '', TAG: tag } })
    .status;
}

const ANCESTRY_CHECK = 'Check the tagged commit is on main';

const GIT_ISOLATION = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

const commitOnBranch = (folder: string, branch: string): string => {
  const options = { cwd: folder, encoding: 'utf8' as const, env: { PATH: process.env.PATH ?? '', ...GIT_ISOLATION } };
  spawnSync('git', ['checkout', '-q', '-B', branch], options);
  spawnSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', branch],
    options,
  );
  return spawnSync('git', ['rev-parse', 'HEAD'], options).stdout.trim();
};

interface AncestryRun {
  code: number | null;
  output: string;
}

function checkAncestry(taggedOn: 'main' | 'side', originMain: 'fetched' | 'absent'): AncestryRun {
  const folder = mkdtempSync(join(tmpdir(), 'release-ancestry-'));
  scratch.push(folder);
  const options = { cwd: folder, encoding: 'utf8' as const, env: { PATH: process.env.PATH ?? '', ...GIT_ISOLATION } };
  spawnSync('git', ['init', '-q'], options);
  const mainCommit = commitOnBranch(folder, 'main');
  if (originMain === 'fetched') spawnSync('git', ['update-ref', 'refs/remotes/origin/main', mainCommit], options);
  const tagged = taggedOn === 'main' ? mainCommit : commitOnBranch(folder, 'side');
  const step = stepNamed(workflow.jobs.verify, ANCESTRY_CHECK);
  const result = spawnSync('bash', ['-e', '-c', step.run!], {
    ...options,
    env: { ...options.env, GITHUB_SHA: tagged },
  });
  return { code: result.status, output: result.stdout + result.stderr };
}

const NPM_STYLE_COMMAND = /(^|[\s;&|(])(npm|npx|bun|node)(\s|$)/m;

const PUBLISH_ACTIONS = ['actions/checkout', 'actions/download-artifact', 'actions/attest-build-provenance'];

const actionOf = (reference: string): string => reference.split('@')[0];

const ASSETS = [
  'dist/hancrafted-darwin-arm64',
  'dist/hancrafted-darwin-arm64.sha256',
  'dist/hancrafted-linux-x64',
  'dist/hancrafted-linux-x64.sha256',
  'dist/hancrafted-windows-x64.exe',
  'dist/hancrafted-windows-x64.exe.sha256',
  'scripts/install.sh',
  'scripts/install.ps1',
];

const ATTESTED = ASSETS.filter((asset) => !asset.endsWith('.sha256'));

const scratch: string[] = [];

afterEach(() => {
  for (const folder of scratch.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const FAKE_UNAME = '#!/bin/sh\ncase "$1" in\n  -m) echo "$MACHINE" ;;\n  *) echo "$SYSTEM" ;;\nesac\n';

function runStep(step: Step, env: Record<string, string>, files: Record<string, string>): number | null {
  const folder = mkdtempSync(join(tmpdir(), 'release-step-'));
  scratch.push(folder);
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), body, { mode: 0o755 });
  }
  const path = `${join(folder, 'bin')}:${process.env.PATH ?? ''}`;
  return spawnSync('bash', ['-e', '-c', step.run!], { cwd: folder, env: { PATH: path, ...env } }).status;
}

const RUNNER_CHECK = 'Check the runner is macOS on arm64';

const runnerCheck = (system: string, machine: string): number | null =>
  runStep(
    stepNamed(workflow.jobs['build-darwin'], RUNNER_CHECK),
    { SYSTEM: system, MACHINE: machine },
    { 'bin/uname': FAKE_UNAME },
  );

const binaryPrinting = (version: string): string => `#!/bin/sh\necho ${version}\n`;

const SMOKE_BINARIES: Record<string, string> = {
  'build-linux': 'hancrafted-linux-x64',
  'build-darwin': 'hancrafted-darwin-arm64',
  'build-windows': 'hancrafted-windows-x64.exe',
};

const smoke = (id: string, tag: string, printed: string): number | null =>
  runStep(
    stepRunning(workflow.jobs[id], '--version'),
    { TAG: tag },
    { [`dist/${SMOKE_BINARIES[id]}`]: binaryPrinting(printed) },
  );

describe('success cases', () => {
  describe('the trigger', () => {
    it('runs on a pushed tag that starts with v and nothing else', () => {
      // ARRANGE
      const expectedTrigger = { push: { tags: ['v*'] } };
      // ACT
      const trigger = workflow.on;
      // ASSERT
      expect(trigger).toEqual(expectedTrigger);
    });

    it('grants no permission at the top and never cancels a release run', () => {
      // ARRANGE
      const expectedConcurrency = { group: 'release-${{ github.ref }}', 'cancel-in-progress': false };
      // ACT
      const { permissions, concurrency } = workflow;
      // ASSERT
      expect(permissions).toEqual({});
      expect(concurrency).toEqual(expectedConcurrency);
    });
  });

  describe('the jobs', () => {
    it('gives every job its own permissions and only publish write access', () => {
      // ARRANGE
      const expected = {
        verify: { contents: 'read' },
        'build-linux': { contents: 'read' },
        'build-darwin': { contents: 'read' },
        'build-windows': { contents: 'read' },
        publish: { contents: 'write', 'id-token': 'write', attestations: 'write' },
      };
      // ACT
      const actual = Object.fromEntries(Object.entries(workflow.jobs).map(([id, job]) => [id, job.permissions]));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('builds only after verify and publishes only after every build', () => {
      // ARRANGE
      const expected = {
        verify: [],
        'build-linux': ['verify'],
        'build-darwin': ['verify'],
        'build-windows': ['verify'],
        publish: ['build-linux', 'build-darwin', 'build-windows'],
      };
      // ACT
      const needs = Object.fromEntries(Object.entries(workflow.jobs).map(([id, job]) => [id, needsOf(job)]));
      // ASSERT
      expect(needs).toEqual(expected);
    });

    it('runs the gate in verify and builds darwin on a macOS runner', () => {
      // ARRANGE
      const { verify, 'build-darwin': darwin } = workflow.jobs;
      const macRunner = 'macos-latest';
      // ACT
      const gate = stepRunning(verify, 'npm run gate');
      // ASSERT
      expect(gate).toBeDefined();
      expect(darwin['runs-on']).toBe(macRunner);
    });

    it('checks out the pinned parity baselines into the runner temp folder before the gate reads them there', () => {
      // ARRANGE
      const { verify } = workflow.jobs;
      const checkoutRun = 'node scripts/parity-checkouts.ts "$RUNNER_TEMP/parity"';
      const parityRoot = '${{ runner.temp }}/parity';
      // ACT
      const checkout = stepRunning(verify, 'scripts/parity-checkouts.ts');
      const gate = stepRunning(verify, 'npm run gate');
      // ASSERT
      expect(checkout.run).toBe(checkoutRun);
      expect(verify.steps.indexOf(checkout)).toBeLessThan(verify.steps.indexOf(gate));
      expect(gate.env?.HANCRAFTED_PARITY_ROOT).toBe(parityRoot);
    });
  });

  describe('the tag check', () => {
    it('passes when the tag is v and the version in version.pure.ts', () => {
      // ARRANGE
      const tag = `v${sourceVersion()}`;
      const expectedCode = 0;
      // ACT
      const code = checkTag(tag);
      // ASSERT
      expect(code).toBe(expectedCode);
    });

    it('takes the tag from the environment and never interpolates an expression into run', () => {
      // ARRANGE
      const step = stepNamed(workflow.jobs.verify, TAG_CHECK);
      // ACT
      const run = step.run!;
      // ASSERT
      expect(step.env).toEqual({ TAG: TAG_FROM_REF });
      expect(run).not.toContain('${{');
    });
  });

  describe('the builds', () => {
    it('builds the linux asset, checks it is an x86-64 ELF file, runs it and writes its sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-linux'];
      // ACT
      const runs = runsOf(job);
      // ASSERT
      expect(runs).toContain('npm run gen:embedded');
      expect(runs).toContain('npm run build:bin:linux-x64');
      expect(runs).toContain('npm run check:linux-asset');
      expect(runs).toContain('dist/hancrafted-linux-x64 --version');
      expect(runs).toContain('shasum -a 256 hancrafted-linux-x64 > hancrafted-linux-x64.sha256');
    });

    it('builds the darwin asset natively, runs it and writes its sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-darwin'];
      // ACT
      const runs = runsOf(job);
      // ASSERT
      expect(runs).toContain('uname -s');
      expect(runs).toContain('uname -m');
      expect(runs).toContain('npm run build:bin');
      expect(runs).toContain('dist/hancrafted-darwin-arm64 --version');
      expect(runs).toContain('shasum -a 256 hancrafted-darwin-arm64 > hancrafted-darwin-arm64.sha256');
    });

    it('builds the windows asset natively from bytes as committed, runs it and writes its sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-windows'];
      const windowsRunner = 'windows-latest';
      // ACT
      const runs = runsOf(job);
      // ASSERT
      expect(job['runs-on']).toBe(windowsRunner);
      expect(job.steps[0].run).toContain('core.autocrlf false');
      expect(runs).toContain('npm run build:bin:windows-x64');
      expect(runs).toContain('dist/hancrafted-windows-x64.exe --version');
      expect(runs).toContain('sha256sum hancrafted-windows-x64.exe > hancrafted-windows-x64.exe.sha256');
    });

    it('verifies the darwin code signature after the build and before the sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-darwin'];
      // ACT
      const runs = runsOf(job);
      // ASSERT
      const verified = runs.indexOf('codesign --verify --strict dist/hancrafted-darwin-arm64');
      expect(verified).toBeGreaterThan(runs.indexOf('npm run build:bin'));
      expect(verified).toBeLessThan(runs.indexOf('shasum -a 256'));
    });

    it.each(Object.keys(SMOKE_BINARIES))('%s compares the smoke run version with the version without the v', (id) => {
      // ARRANGE
      const job = workflow.jobs[id];
      // ACT
      const smoke = stepRunning(job, '--version');
      // ASSERT
      expect(smoke.env?.TAG).toBe(TAG_FROM_REF);
      expect(smoke.run).toContain('${TAG#v}');
      expect(smoke.run).not.toContain('${{');
    });

    it.each(Object.keys(SMOKE_BINARIES))('%s uploads the binary and its sum', (id) => {
      // ARRANGE
      const job = workflow.jobs[id];
      // ACT
      const upload = stepUsing(job, 'actions/upload-artifact');
      // ASSERT
      expect(String(upload.with?.path)).toContain('.sha256');
      expect(upload.with?.['if-no-files-found']).toBe('error');
    });
  });

  describe('the step scripts', () => {
    it.each(Object.keys(SMOKE_BINARIES))('%s passes when its binary prints the version the tag names', (id) => {
      // ARRANGE
      const version = '1.2.3';
      const expectedCode = 0;
      // ACT
      const code = smoke(id, `v${version}`, version);
      // ASSERT
      expect(code).toBe(expectedCode);
    });

    it('passes the darwin runner check on macOS arm64', () => {
      // ARRANGE
      const expectedCode = 0;
      // ACT
      const code = runnerCheck('Darwin', 'arm64');
      // ASSERT
      expect(code).toBe(expectedCode);
    });
  });

  describe('publish', () => {
    it('verifies each downloaded sum before it attests or releases', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const check = job.steps.findIndex((step) => step.run?.includes('shasum -a 256 -c'));
      const attest = job.steps.findIndex((step) => step.uses?.startsWith('actions/attest-build-provenance@'));
      const release = job.steps.findIndex((step) => step.run?.includes('gh release create'));
      // ASSERT
      expect(check).toBeGreaterThanOrEqual(0);
      expect(job.steps[check].run).toContain('shasum -a 256 -c hancrafted-linux-x64.sha256');
      expect(job.steps[check].run).toContain('shasum -a 256 -c hancrafted-darwin-arm64.sha256');
      expect(job.steps[check].run).toContain('shasum -a 256 -c hancrafted-windows-x64.exe.sha256');
      expect(check).toBeLessThan(attest);
      expect(attest).toBeLessThan(release);
    });

    it('attests every binary and both installers', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const attest = stepUsing(job, 'actions/attest-build-provenance');
      // ASSERT
      const subjects = String(attest.with?.['subject-path'])
        .split('\n')
        .filter((line) => line !== '');
      expect(subjects).toEqual(ATTESTED);
    });

    it('creates a draft release for the tag with every asset through gh and the workflow token', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      const expectedEnv = { GH_TOKEN: '${{ github.token }}', TAG: TAG_FROM_REF };
      // ACT
      const step = stepRunning(job, 'gh release create');
      // ASSERT
      expect(step.run).toContain('gh release create "$TAG" --draft --verify-tag');
      expect(step.run).toContain('--repo "$GITHUB_REPOSITORY"');
      for (const asset of ASSETS) expect(step.run).toContain(asset);
      expect(step.env).toEqual(expectedEnv);
      expect(step.run).not.toContain('${{');
    });

    it('checks out without keeping credentials', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const checkout = stepUsing(job, 'actions/checkout');
      // ASSERT
      expect(checkout.with?.['persist-credentials']).toBe(false);
    });

    it('runs no npm, npx, bun or node command and uses only checkout, download-artifact and attest-build-provenance', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const commands = job.steps
        .flatMap((step) => (step.run ?? '').split('\n'))
        .filter((line) => NPM_STYLE_COMMAND.test(line));
      const actions = [...new Set(job.steps.flatMap((step) => (step.uses === undefined ? [] : actionOf(step.uses))))];
      // ASSERT
      expect(commands).toEqual([]);
      expect(actions.sort()).toEqual([...PUBLISH_ACTIONS].sort());
    });
  });

  describe('the main ancestry check', () => {
    it('passes when the tagged commit is on origin/main', () => {
      // ARRANGE
      const expectedCode = 0;
      // ACT
      const run = checkAncestry('main', 'fetched');
      // ASSERT
      expect(run.code).toBe(expectedCode);
    });

    it('runs in verify and takes the commit from the environment', () => {
      // ARRANGE
      const job = workflow.jobs.verify;
      // ACT
      const step = stepNamed(job, ANCESTRY_CHECK);
      // ASSERT
      expect(step.run).toContain('git merge-base --is-ancestor "$GITHUB_SHA" origin/main');
      expect(step.run).not.toContain('${{');
    });

    it('fetches the full history in verify, so origin/main exists for the check', () => {
      // ARRANGE
      const job = workflow.jobs.verify;
      // ACT
      const checkout = stepUsing(job, 'actions/checkout');
      // ASSERT
      expect(checkout.with?.['fetch-depth']).toBe(0);
    });
  });

  describe('the caches', () => {
    it('keeps every release job free of actions/cache and of the setup-node cache', () => {
      // ARRANGE
      const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
      // ACT
      const caches = steps.filter((step) => step.uses?.startsWith('actions/cache@'));
      const nodeCaches = steps.filter(
        (step) => step.uses?.startsWith('actions/setup-node@') && step.with?.cache !== undefined,
      );
      // ASSERT
      expect(caches).toEqual([]);
      expect(nodeCaches).toEqual([]);
    });

    it('turns the package manager cache off in every setup-node step', () => {
      // ARRANGE
      const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
      // ACT
      const nodeSteps = steps.filter((step) => step.uses?.startsWith('actions/setup-node@'));
      // ASSERT
      expect(nodeSteps.length).toBeGreaterThan(0);
      expect(nodeSteps.filter((step) => step.with?.['package-manager-cache'] !== false)).toEqual([]);
    });

    it('turns the bun cache off in every setup-bun step', () => {
      // ARRANGE
      const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
      // ACT
      const bunSteps = steps.filter((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
      // ASSERT
      expect(bunSteps.length).toBeGreaterThan(0);
      expect(bunSteps.filter((step) => step.with?.['no-cache'] !== true)).toEqual([]);
    });
  });

  describe('the action pins', () => {
    it('pins attest-build-provenance in the action table', () => {
      // ARRANGE
      const expected = {
        repository: 'actions/attest-build-provenance',
        commit: '4d101475d8b20a2381f78447822ac1eab6504dd8',
        version: 'v4.2.2',
      };
      // ACT
      const pin = (ACTION_PINS as Record<string, unknown>).attestBuildProvenance;
      // ASSERT
      expect(pin).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('the main ancestry check', () => {
    it('fails with an error that names the commit when it is not on origin/main', () => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const run = checkAncestry('side', 'fetched');
      // ASSERT
      expect(run.code).toBe(expectedCode);
      expect(run.output).toContain('::error::');
      expect(run.output).toContain('main');
    });

    it('fails when origin/main was not fetched', () => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const run = checkAncestry('main', 'absent');
      // ASSERT
      expect(run.code).toBe(expectedCode);
    });
  });

  describe('the step scripts', () => {
    it.each(Object.keys(SMOKE_BINARIES))('%s fails when its binary prints another version than the tag names', (id) => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const code = smoke(id, 'v1.2.3', '1.2.4');
      // ASSERT
      expect(code).toBe(expectedCode);
    });

    it.each([
      ['Linux on x86_64', 'Linux', 'x86_64'],
      ['Linux on arm64', 'Linux', 'arm64'],
      ['macOS on x86_64', 'Darwin', 'x86_64'],
    ])('fails the darwin runner check on %s', (_name, system, machine) => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const code = runnerCheck(system, machine);
      // ASSERT
      expect(code).toBe(expectedCode);
    });
  });

  describe('the tag check', () => {
    it.each([
      ['a tag for another version', 'v9.9.9'],
      ['the version without the v', sourceVersion()],
      ['a tag with a suffix', `v${sourceVersion()}-rc.1`],
      ['a tag with a longer patch', `v${sourceVersion()}0`],
      ['an empty tag', ''],
    ])('fails for %s', (_name, tag) => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const code = checkTag(tag);
      // ASSERT
      expect(code).toBe(expectedCode);
    });
  });

  describe('the permissions', () => {
    it('gives no build or verify job the right to write', () => {
      // ARRANGE
      const readOnly = ['verify', ...Object.keys(SMOKE_BINARIES)];
      // ACT
      const writers = readOnly.filter((id) =>
        Object.values(workflow.jobs[id].permissions ?? {}).some((level) => level === 'write'),
      );
      // ASSERT
      expect(writers).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('the checkouts', () => {
    it('keep no credentials in any job', () => {
      // ARRANGE
      const checkouts = Object.entries(workflow.jobs).flatMap(([id, job]) =>
        job.steps.filter((step) => step.uses?.startsWith('actions/checkout@')).map((step) => ({ id, step })),
      );
      // ACT
      const keeping = checkouts.filter(({ step }) => step.with?.['persist-credentials'] !== false).map(({ id }) => id);
      // ASSERT
      expect(checkouts.length).toBe(Object.keys(workflow.jobs).length);
      expect(keeping).toEqual([]);
    });
  });

  describe('the comments', () => {
    it('carries no comment line in the workflow file', () => {
      // ARRANGE
      const lines = releaseText.split('\n');
      // ACT
      const comments = lines.filter((line) => line.trimStart().startsWith('#'));
      // ASSERT
      expect(comments).toEqual([]);
    });
  });

  describe('the actions', () => {
    it('names each by a 40-character commit, never a tag or a branch', () => {
      // ARRANGE
      const commitPinned = /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/;
      // ACT
      const uses = Object.values(workflow.jobs).flatMap((job) => job.steps.flatMap((step) => step.uses ?? []));
      // ASSERT
      expect(uses.length).toBeGreaterThan(0);
      expect(uses.filter((reference) => !commitPinned.test(reference))).toEqual([]);
    });
  });

  describe('the release step', () => {
    it('is the only place that writes a release and uses no third-party release action', () => {
      // ARRANGE
      const creates = releaseText.split('gh release create').length - 1;
      // ACT
      const thirdParty = ['softprops', 'action-gh-release', 'ncipollo'].filter((name) => releaseText.includes(name));
      // ASSERT
      expect(creates).toBe(1);
      expect(thirdParty).toEqual([]);
    });

    it('keeps the draft and verify-tag flags', () => {
      // ARRANGE
      const flags = ['--draft', '--verify-tag'];
      // ACT
      const missing = flags.filter((flag) => !releaseText.includes(flag));
      // ASSERT
      expect(missing).toEqual([]);
    });
  });
});
