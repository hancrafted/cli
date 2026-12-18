import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PARITY_PINS } from './parity-checkouts.ts';

const SCRIPT = resolve('scripts/parity-checkouts.ts');

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'parity-checkouts-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const checkOutInto = (destination: string) =>
  spawnSync(process.execPath, [SCRIPT, destination], {
    encoding: 'utf8',
    env: { ...process.env, GIT_CEILING_DIRECTORIES: folder },
  });

describe('success cases', () => {
  describe('the pins', () => {
    it('name the three predecessor repositories on GitHub', () => {
      // ARRANGE
      const expected = ['hancrafted/markdown-harness', 'hancrafted/typescript-ai-harness', 'hancrafted/skills'];
      // ACT
      const repositories = Object.values(PARITY_PINS).map((pin) => pin.repository);
      // ASSERT
      expect(repositories).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('the pins', () => {
    it('name each commit by its full 40-character SHA, never a branch, a tag or a short SHA', () => {
      // ARRANGE
      const fullSha = /^[0-9a-f]{40}$/;
      // ACT
      const unpinned = Object.values(PARITY_PINS).filter((pin) => !fullSha.test(pin.commit));
      // ASSERT
      expect(unpinned).toEqual([]);
    });
  });

  describe('the checkout script', () => {
    it('refuses a checkout folder that holds another commit instead of replacing it', () => {
      // ARRANGE
      const checkout = join(folder, 'markdown-harness');
      mkdirSync(checkout);
      spawnSync('git', ['init', '-q'], { cwd: checkout });
      const expectedMessage = `${checkout} holds no commit, not hancrafted/markdown-harness at ${PARITY_PINS.markdownHarness.commit}`;
      // ACT
      const result = checkOutInto(folder);
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(expectedMessage);
    });

    it('exits 2 with its usage when no folder is given', () => {
      // ARRANGE
      const usage = 'usage: node scripts/parity-checkouts.ts <folder>';
      // ACT
      const result = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
      // ASSERT
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(usage);
    });
  });
});

describe('edge cases', () => {
  describe('the checkout script', () => {
    it('refuses a plain folder in place of a checkout and leaves it untouched', () => {
      // ARRANGE
      const checkout = join(folder, 'markdown-harness');
      mkdirSync(checkout);
      writeFileSync(join(checkout, 'notes.md'), '# mine\n');
      const expectedEntries = ['notes.md'];
      // ACT
      const result = checkOutInto(folder);
      // ASSERT
      expect(result.status).toBe(1);
      expect(readdirSync(checkout)).toEqual(expectedEntries);
    });
  });
});
