import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkOut, PARITY_PINS } from './parity-checkouts.ts';

const PIN = PARITY_PINS.typescriptAiHarness;

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'parity-checkouts-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('checkOut', () => {
    it('keeps a checkout that is already at the pinned commit', () => {
      // ARRANGE
      const git = (...args: string[]) =>
        spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: folder, encoding: 'utf8' });
      git('init', '-q');
      git('commit', '-q', '--allow-empty', '-m', 'pinned');
      const commit = git('rev-parse', 'HEAD').stdout.trim();
      // ACT
      const actual = checkOut({ ...PIN, commit }, folder);
      // ASSERT
      expect(actual).toBe(`${folder} already at ${commit}`);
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

  describe('checkOut', () => {
    it('refuses a checkout folder that holds another commit instead of replacing it', () => {
      // ARRANGE
      const checkout = join(folder, 'typescript-ai-harness');
      mkdirSync(checkout);
      spawnSync('git', ['init', '-q'], { cwd: checkout });
      const expectedMessage = `${checkout} holds no commit, not hancrafted/typescript-ai-harness at ${PIN.commit}`;
      // ACT
      const act = () => checkOut(PIN, checkout);
      // ASSERT
      expect(act).toThrow(expectedMessage);
    });
  });
});

describe('edge cases', () => {
  describe('checkOut', () => {
    it('refuses a plain folder in place of a checkout and leaves it untouched', () => {
      // ARRANGE
      const checkout = join(folder, 'typescript-ai-harness');
      mkdirSync(join(checkout, '.git'), { recursive: true });
      writeFileSync(join(checkout, 'notes.md'), '# mine\n');
      const expectedEntries = ['.git', 'notes.md'];
      // ACT
      const act = () => checkOut(PIN, checkout);
      // ASSERT
      expect(act).toThrow(`${checkout} holds no commit`);
      expect(readdirSync(checkout).toSorted()).toEqual(expectedEntries);
    });
  });
});
