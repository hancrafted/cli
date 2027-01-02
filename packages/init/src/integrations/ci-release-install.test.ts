import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { writtenIn } from '../config/project-setup.testing.ts';
import { CONSUMERS, cwd, flow, generate, startEachTestInEmptyFolder } from './testing/generated-ci-binary.impure.ts';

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
  const { hancraftedVersion } = writtenIn(readFileSync(join(cwd, 'hancrafted.config.yaml'), 'utf8'));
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

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('ciBinary', () => {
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
      expect(run.stderr).toContain(
        'hancraftedVersion in hancrafted.config.yaml must name a published hancrafted release',
      );
      expect(run.stderr).toContain('ciBinary');
      expect(run.stderr).not.toContain('U7');
      expect(run.stderr).not.toContain('until a release exists');
      expect(run.installed).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('ciBinary', () => {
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
