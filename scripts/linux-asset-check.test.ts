import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { elfProblems } from './linux-asset-check.ts';

const SCRIPT = resolve('scripts/linux-asset-check.ts');

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'linux-asset-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const header = (machine: number, bitClass = 2, magic = [0x7f, 0x45, 0x4c, 0x46]): Uint8Array => {
  const bytes = new Uint8Array(64);
  bytes.set(magic);
  bytes[4] = bitClass;
  bytes[18] = machine & 0xff;
  bytes[19] = machine >> 8;
  return bytes;
};

describe('success cases', () => {
  describe('elfProblems', () => {
    it('passes when the file is a 64-bit x86-64 ELF file', () => {
      // ARRANGE
      const bytes = header(0x3e);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('the check script', () => {
    it('exits 1 for a file that is not x86-64', () => {
      // ARRANGE
      writeFileSync(join(folder, 'asset'), header(0xb7));
      // ACT
      const run = spawnSync('node', [SCRIPT, join(folder, 'asset')], { encoding: 'utf8' });
      // ASSERT
      expect(run.status).toBe(1);
    });
  });

  describe('elfProblems', () => {
    it('fails when the file is a Mach-O binary of the host', () => {
      // ARRANGE
      const bytes = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe, 0, 0, 0, 0]);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['it is not an ELF file']);
    });

    it('fails when the ELF file is for arm64', () => {
      // ARRANGE
      const bytes = header(0xb7);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['its machine is 0xb7, not x86-64']);
    });

    it('fails when the ELF file is 32-bit', () => {
      // ARRANGE
      const bytes = header(0x3e, 1);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['it is not a 64-bit ELF file']);
    });
  });
});

describe('edge cases', () => {
  describe('the check script', () => {
    it('reads dist/hancrafted-linux-x64 when no path is given', () => {
      // ARRANGE
      mkdirSync(join(folder, 'dist'));
      writeFileSync(join(folder, 'dist', 'hancrafted-linux-x64'), header(0x3e));
      // ACT
      const run = spawnSync('node', [SCRIPT], { cwd: folder, encoding: 'utf8' });
      // ASSERT
      expect(run.status).toBe(0);
    });

    it('fails when there is no file at the default path', () => {
      // ARRANGE
      const empty = folder;
      // ACT
      const run = spawnSync('node', [SCRIPT], { cwd: empty, encoding: 'utf8' });
      // ASSERT
      expect(run.status).not.toBe(0);
    });
  });
});
