import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const INSTALL_SCRIPT = resolve('scripts/install.sh');

const ASSET = 'hancrafted-darwin-arm64';

const VERSION = '1.2.3';

const EXPORT_LINE = 'export PATH="$HOME/.local/bin:$PATH"';

const binaryPrinting = (version: string): string => `#!/bin/sh\necho ${version}\n`;

const sumOf = (bytes: string): string => createHash('sha256').update(bytes).digest('hex');

const FAKE_UNAME = `#!/bin/sh
case "$1" in
  -m) echo "$FAKE_UNAME_MACHINE" ;;
  *) echo "$FAKE_UNAME_SYSTEM" ;;
esac
`;

const REAL_CURL = spawnSync('sh', ['-c', 'command -v curl'], { encoding: 'utf8' }).stdout.trim();

const LOGGING_CURL = `#!/bin/sh
printf '%s\\n' "$*" >> "$FAKE_CURL_LOG"
exec "$REAL_CURL" "$@"
`;

const FAILING_COMMAND = '#!/bin/sh\nexit 1\n';

interface Platform {
  system: string;
  machine: string;
}

const MAC: Platform = { system: 'Darwin', machine: 'arm64' };

const LINUX: Platform = { system: 'Linux', machine: 'x86_64' };

const LINUX_ASSET = 'hancrafted-linux-x64';

interface Run {
  code: number | null;
  stdout: string;
  stderr: string;
}

let scratch: string;

const home = (): string => join(scratch, 'home');

const releaseFolder = (): string => join(scratch, 'release');

const bindir = (): string => join(home(), '.local', 'bin');

const installedBinary = (): string => join(bindir(), 'hancrafted');

const tempRoot = (): string => join(scratch, 'tmp');

const curlLog = (): string => join(scratch, 'curl.log');

const curlCalls = (): string[] =>
  existsSync(curlLog())
    ? readFileSync(curlLog(), 'utf8')
        .split('\n')
        .filter((line) => line !== '')
    : [];

const tempLeftovers = (): string[] => readdirSync(tempRoot());

const stagedFiles = (): string[] =>
  existsSync(bindir())
    ? readdirSync(bindir(), { recursive: true })
        .map(String)
        .filter((name) => name.split('/').some((part) => part.startsWith('.hancrafted.')))
    : [];

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'install-sh-'));
  mkdirSync(home());
  mkdirSync(tempRoot());
  mkdirSync(join(scratch, 'fake-bin'));
  writeFileSync(join(scratch, 'fake-bin', 'uname'), FAKE_UNAME);
  chmodSync(join(scratch, 'fake-bin', 'uname'), 0o755);
  writeFileSync(join(scratch, 'fake-bin', 'curl'), LOGGING_CURL);
  chmodSync(join(scratch, 'fake-bin', 'curl'), 0o755);
});

function fakeCommand(name: string, body: string): void {
  writeFileSync(join(scratch, 'fake-bin', name), body);
  chmodSync(join(scratch, 'fake-bin', name), 0o755);
}

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

interface Published {
  asset: string;
  bytes: string;
  sum?: string;
}

function publishAsset(folder: string, { asset, bytes, sum = sumOf(bytes) }: Published): void {
  const directory = join(releaseFolder(), folder);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, asset), bytes);
  writeFileSync(join(directory, `${asset}.sha256`), `${sum}  ${asset}\n`);
}

const publish = (folder: string, bytes: string, sum?: string): void =>
  publishAsset(folder, { asset: ASSET, bytes, sum });

interface Setup {
  platform?: Platform;
  extraPath?: string[];
  overrides?: Record<string, string | undefined>;
}

function environment(setup: Setup, base: string): Record<string, string> {
  const platform = setup.platform ?? MAC;
  const merged: Record<string, string | undefined> = {
    HOME: home(),
    TMPDIR: tempRoot(),
    PATH: [join(scratch, 'fake-bin'), ...(setup.extraPath ?? []), process.env.PATH ?? ''].join(':'),
    HANCRAFTED_RELEASE_BASE: base,
    FAKE_UNAME_SYSTEM: platform.system,
    FAKE_UNAME_MACHINE: platform.machine,
    FAKE_CURL_LOG: curlLog(),
    REAL_CURL,
    ...setup.overrides,
  };
  return Object.fromEntries(
    Object.entries(merged).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

function install(args: string[], setup: Setup = {}): Run {
  const result = spawnSync('sh', [INSTALL_SCRIPT, ...args], {
    cwd: scratch,
    encoding: 'utf8',
    env: environment(setup, `file://${releaseFolder()}`),
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function installFromStdin(script: string, args: string[] = []): Run {
  const result = spawnSync('sh', ['-s', '--', ...args], {
    cwd: scratch,
    encoding: 'utf8',
    input: script,
    env: environment({}, `file://${releaseFolder()}`),
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

type Route = { status: 200; body: string } | { status: 302; location: string };

async function installFromServer(routes: Record<string, Route>): Promise<Run> {
  const server = createServer((request, response) => {
    const route = routes[request.url ?? ''];
    if (route === undefined) {
      response.statusCode = 404;
      response.end('not found');
    } else if (route.status === 302) {
      response.statusCode = 302;
      response.setHeader('Location', route.location);
      response.end();
    } else {
      response.end(route.body);
    }
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  const { port } = server.address() as AddressInfo;
  const child = spawn('sh', [INSTALL_SCRIPT], {
    cwd: scratch,
    env: environment({}, `http://127.0.0.1:${port}`),
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const code = await new Promise<number | null>((closed) => child.on('close', closed));
  await new Promise<void>((stopped) => server.close(() => stopped()));
  return { code, stdout, stderr };
}

const sumLine = (bytes: string): string => `${sumOf(bytes)}  ${ASSET}\n`;

const isExecutable = (path: string): boolean => (statSync(path).mode & 0o111) === 0o111;

describe('success cases', () => {
  describe('a good sum', () => {
    it('installs an executable hancrafted under HOME/.local/bin and prints its version', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(isExecutable(installedBinary())).toBe(true);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(VERSION));
      expect(run.stdout).toContain(VERSION);
    });

    it('takes the latest release when no version is given', () => {
      // ARRANGE
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = install([]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(VERSION));
    });

    it('takes a version with a leading v from the same download folder as one without', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([`v${VERSION}`]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(VERSION));
    });
  });

  describe('the asset for the platform', () => {
    it.each([
      ['macOS on arm64', MAC, 'darwin build'],
      ['Linux on x86_64', LINUX, 'linux build'],
    ])('installs the build for %s from a release that holds both', (_name, platform, expected) => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting('darwin build'));
      publishAsset(`download/v${VERSION}`, { asset: LINUX_ASSET, bytes: binaryPrinting('linux build') });
      // ACT
      const run = install([VERSION], { platform });
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(expected));
    });
  });

  describe('the temp folder and the download', () => {
    it('removes the temp folder after a success', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(tempLeftovers()).toEqual([]);
    });

    it('takes a prerelease version', () => {
      // ARRANGE
      const prerelease = '1.2.3-rc.1';
      publish(`download/v${prerelease}`, binaryPrinting(prerelease));
      // ACT
      const run = install([prerelease]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(prerelease));
    });

    it('installs from a server that answers directly, so a refused redirect is the only difference below', async () => {
      // ARRANGE
      const bytes = binaryPrinting(VERSION);
      const routes: Record<string, Route> = {
        [`/latest/download/${ASSET}`]: { status: 200, body: bytes },
        [`/latest/download/${ASSET}.sha256`]: { status: 200, body: sumLine(bytes) },
      };
      // ACT
      const run = await installFromServer(routes);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(bytes);
    });
  });

  describe('the path note', () => {
    it('prints the export line when HOME/.local/bin is not on PATH', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.stdout.split('\n')).toContain(EXPORT_LINE);
    });

    it('prints no export line when HOME/.local/bin is already on PATH', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION], { extraPath: [bindir()] });
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.stdout + run.stderr).not.toContain('export PATH');
    });
  });
});

describe('failure cases', () => {
  describe('a bad sum', () => {
    it('exits non-zero, names the mismatch and installs nothing', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION), sumOf('other bytes'));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain('sha256');
      expect(existsSync(installedBinary())).toBe(false);
    });

    it('leaves a hancrafted that is already installed untouched', () => {
      // ARRANGE
      const previous = binaryPrinting('0.0.9');
      mkdirSync(dirname(installedBinary()), { recursive: true });
      writeFileSync(installedBinary(), previous, { mode: 0o755 });
      publish(`download/v${VERSION}`, binaryPrinting(VERSION), sumOf('other bytes'));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(previous);
    });

    it('exits non-zero and installs nothing when the sum file is not a sum', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION), 'not-a-sum');
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('a mismatch', () => {
    it('names a release published between the two downloads when no version was given', () => {
      // ARRANGE
      const benign = 'published between the two downloads';
      const advice = 'pass a version';
      publish('latest/download', binaryPrinting(VERSION), sumOf('other bytes'));
      // ACT
      const run = install([]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain(benign);
      expect(run.stderr).toContain(advice);
      expect(existsSync(installedBinary())).toBe(false);
    });

    it('does not name a newer release when the version was pinned', () => {
      // ARRANGE
      const benign = 'published between the two downloads';
      publish(`download/v${VERSION}`, binaryPrinting(VERSION), sumOf('other bytes'));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).not.toContain(benign);
    });

    it('removes the temp folder', () => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION), sumOf('other bytes'));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(tempLeftovers()).toEqual([]);
    });
  });

  describe('a redirect away from https', () => {
    it.each([
      ['the binary', `/latest/download/${ASSET}`, `/latest/download/${ASSET}.sha256`],
      ['the sum', `/latest/download/${ASSET}.sha256`, `/latest/download/${ASSET}`],
    ])('is refused for %s and installs nothing', async (_name, redirected, direct) => {
      // ARRANGE
      const bytes = binaryPrinting(VERSION);
      const bodies: Record<string, string> = {
        [`/latest/download/${ASSET}`]: bytes,
        [`/latest/download/${ASSET}.sha256`]: sumLine(bytes),
      };
      const routes: Record<string, Route> = {
        [redirected]: { status: 302, location: '/mirror' },
        '/mirror': { status: 200, body: bodies[redirected] },
        [direct]: { status: 200, body: bodies[direct] },
      };
      // ACT
      const run = await installFromServer(routes);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('HOME', () => {
    it.each([
      ['unset', undefined],
      ['empty', ''],
    ])('exits non-zero, names HOME and downloads nothing when it is %s', (_name, value) => {
      // ARRANGE
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = install([], { overrides: { HOME: value } });
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain('HOME');
      expect(curlCalls()).toEqual([]);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('the install folder', () => {
    it('refuses a directory where the binary goes and leaves no staged file under it', () => {
      // ARRANGE
      mkdirSync(installedBinary(), { recursive: true });
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain('directory');
      expect(stagedFiles()).toEqual([]);
    });

    it.each(['chmod', 'mv'])('leaves no staged file behind when %s fails', (command) => {
      // ARRANGE
      fakeCommand(command, FAILING_COMMAND);
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(stagedFiles()).toEqual([]);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('a platform without a build', () => {
    it.each([
      ['Linux on arm64', { system: 'Linux', machine: 'aarch64' }, 'Linux on x64'],
      ['macOS on x86_64', { system: 'Darwin', machine: 'x86_64' }, 'macOS on Apple silicon'],
      ['Git Bash on Windows', { system: 'MINGW64_NT-10.0-26100', machine: 'x86_64' }, 'install.ps1 | iex'],
    ])('refuses %s, says what to use and downloads nothing', (_name, platform, advice) => {
      // ARRANGE
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      publishAsset(`download/v${VERSION}`, { asset: LINUX_ASSET, bytes: binaryPrinting(VERSION) });
      // ACT
      const run = install([VERSION], { platform });
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain(advice);
      expect(curlCalls()).toEqual([]);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('a release that is missing', () => {
    it('exits non-zero and installs nothing when the asset does not exist', () => {
      // ARRANGE
      mkdirSync(releaseFolder());
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('the version argument', () => {
    it.each([
      'banana',
      '1.2',
      '1.2.3/../x',
      '../../evil',
      'x/../../../evil\n0.3.0',
      '../../x/1.2.3',
      '1.2.3/../../x',
      '1.2.3\n',
      'v1.2.3 ',
    ])('refuses %j as a version before any download', (version) => {
      // ARRANGE
      const complaint = 'version';
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = install([version]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain(complaint);
      expect(curlCalls()).toEqual([]);
      expect(existsSync(installedBinary())).toBe(false);
    });

    it('does not fall back to the latest release when the named version is missing', () => {
      // ARRANGE
      const missingVersion = '9.9.9';
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = install([missingVersion]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(existsSync(installedBinary())).toBe(false);
    });
  });

  describe('a script cut short in a pipe', () => {
    const lines = readFileSync(INSTALL_SCRIPT, 'utf8').split('\n').slice(0, -1);
    const prefix = (count: number): string => `${lines.slice(0, count).join('\n')}\n`;

    it.each([
      ['the first half', Math.floor(lines.length / 2)],
      ['three quarters', Math.floor((lines.length * 3) / 4)],
      ['all but the last line', lines.length - 1],
    ])('runs nothing when only %s arrives', (_name, count) => {
      // ARRANGE
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      installFromStdin(prefix(count));
      // ASSERT
      expect(curlCalls()).toEqual([]);
      expect(existsSync(bindir())).toBe(false);
    });

    it('installs when the whole script arrives', () => {
      // ARRANGE
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = installFromStdin(`${lines.join('\n')}\n`);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(VERSION));
    });
  });

  describe('an existing install', () => {
    it('is replaced by the verified download', () => {
      // ARRANGE
      mkdirSync(dirname(installedBinary()), { recursive: true });
      writeFileSync(installedBinary(), binaryPrinting('0.0.9'), { mode: 0o755 });
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(installedBinary(), 'utf8')).toBe(binaryPrinting(VERSION));
    });
  });

  describe('the shell profile', () => {
    it('is left alone', () => {
      // ARRANGE
      const original = 'original\n';
      const profile = join(home(), '.profile');
      writeFileSync(profile, original);
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION]);
      // ASSERT
      expect(run.code).toBe(0);
      expect(readFileSync(profile, 'utf8')).toBe(original);
      expect(existsSync(join(home(), '.zshrc'))).toBe(false);
    });
  });
});
