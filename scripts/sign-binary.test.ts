import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { commandProblems, signCommands, verifyCommands } from './sign-binary.ts';

const SCRIPT = resolve('scripts/sign-binary.ts');
const onMac = process.platform === 'darwin';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'sign-binary-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function changedAfterSigning(): string {
  const original = join(folder, 'original');
  copyFileSync('/bin/echo', original);
  commandProblems(signCommands(process.platform, original));
  const bytes = readFileSync(original);
  const text = bytes.lastIndexOf('__TEXT');
  bytes[text + 0x400] = (bytes[text + 0x400] ?? 0) ^ 0xff;
  const changed = join(folder, 'changed');
  writeFileSync(changed, bytes, { mode: 0o755 });
  return changed;
}

describe('success cases', () => {
  describe('the sign script', () => {
    it.runIf(onMac)('gives a binary whose bytes changed after signing a valid signature', () => {
      // ARRANGE
      const binary = changedAfterSigning();
      // ACT
      const run = spawnSync('node', [SCRIPT, binary], { encoding: 'utf8' });
      // ASSERT
      expect([run.status, run.stderr]).toEqual([0, '']);
      expect(commandProblems(verifyCommands('darwin', binary))).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('verifyCommands', () => {
    it.runIf(onMac)('reports a binary whose bytes changed after signing', () => {
      // ARRANGE
      const binary = changedAfterSigning();
      // ACT
      const problems = commandProblems(verifyCommands('darwin', binary));
      // ASSERT
      expect(problems.join()).toContain('invalid signature');
    });
  });

  describe('commandProblems', () => {
    it('stops at the first command that fails and names it', () => {
      // ARRANGE
      const commands = [
        ['node', '-e', 'process.exit(3)'],
        ['node', '-e', 'process.exit(4)'],
      ];
      // ACT
      const problems = commandProblems(commands);
      // ASSERT
      expect(problems).toEqual(['node -e process.exit(3): exit 3: ']);
    });

    it('names a command that is not installed', () => {
      // ARRANGE
      const commands = [['no-such-codesign']];
      // ACT
      const problems = commandProblems(commands);
      // ASSERT
      expect(problems.join()).toContain('ENOENT');
    });
  });
});

describe('edge cases', () => {
  describe('the sign script', () => {
    it.runIf(onMac)('keeps the build time, so verify still sees a binary that the build did not write', () => {
      // ARRANGE
      const binary = changedAfterSigning();
      const buildTime = new Date('2026-01-02T03:04:05Z');
      utimesSync(binary, buildTime, buildTime);
      // ACT
      const run = spawnSync('node', [SCRIPT, binary], { encoding: 'utf8' });
      // ASSERT
      expect(run.status).toBe(0);
      expect(statSync(binary).mtime).toEqual(buildTime);
    });

    it('leaves a missing binary to the outputs check of verify, which builds again', () => {
      // ARRANGE
      const binary = join(folder, 'missing');
      // ACT
      const run = spawnSync('node', [SCRIPT, binary], { encoding: 'utf8' });
      // ASSERT
      expect([run.status, run.stderr]).toEqual([0, '']);
      expect(existsSync(binary)).toBe(false);
    });
  });

  describe('signCommands', () => {
    it('runs nothing off macOS, where codesign does not exist', () => {
      // ARRANGE
      const platform = 'linux';
      // ACT
      const commands = [...signCommands(platform, 'binary'), ...verifyCommands(platform, 'binary')];
      // ASSERT
      expect(commands).toEqual([]);
    });
  });
});
