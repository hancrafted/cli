import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

interface Platform {
  system: string;
  machine: string;
}

const MAC: Platform = { system: 'Darwin', machine: 'arm64' };

interface Run {
  code: number | null;
  stdout: string;
  stderr: string;
}

let scratch: string;

const home = (): string => join(scratch, 'home');

const releaseFolder = (): string => join(scratch, 'release');

const installedBinary = (): string => join(home(), '.local', 'bin', 'hancrafted');

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'install-sh-'));
  mkdirSync(home());
  mkdirSync(join(scratch, 'fake-bin'));
  writeFileSync(join(scratch, 'fake-bin', 'uname'), FAKE_UNAME);
  chmodSync(join(scratch, 'fake-bin', 'uname'), 0o755);
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function publish(folder: string, bytes: string, sum: string = sumOf(bytes)): void {
  const directory = join(releaseFolder(), folder);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, ASSET), bytes);
  writeFileSync(join(directory, `${ASSET}.sha256`), `${sum}  ${ASSET}\n`);
}

function install(args: string[], platform: Platform = MAC, extraPath: string[] = []): Run {
  const result = spawnSync('sh', [INSTALL_SCRIPT, ...args], {
    cwd: scratch,
    encoding: 'utf8',
    env: {
      HOME: home(),
      PATH: [join(scratch, 'fake-bin'), ...extraPath, process.env.PATH ?? ''].join(':'),
      HANCRAFTED_RELEASE_BASE: `file://${releaseFolder()}`,
      FAKE_UNAME_SYSTEM: platform.system,
      FAKE_UNAME_MACHINE: platform.machine,
    },
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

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
      const run = install([VERSION], MAC, [join(home(), '.local', 'bin')]);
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

  describe('a platform other than macOS on arm64', () => {
    it.each([
      ['Linux on x86_64', { system: 'Linux', machine: 'x86_64' }],
      ['Linux on arm64', { system: 'Linux', machine: 'arm64' }],
      ['macOS on x86_64', { system: 'Darwin', machine: 'x86_64' }],
    ])('refuses %s with a message and installs nothing', (_name, platform) => {
      // ARRANGE
      const refusal = 'macOS on Apple silicon';
      publish(`download/v${VERSION}`, binaryPrinting(VERSION));
      // ACT
      const run = install([VERSION], platform);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain(refusal);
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
    it.each(['banana', '1.2', '1.2.3/../x', '../../evil'])('refuses %j as a version before any download', (version) => {
      // ARRANGE
      const complaint = 'version';
      publish('latest/download', binaryPrinting(VERSION));
      // ACT
      const run = install([version]);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.stderr).toContain(complaint);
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
