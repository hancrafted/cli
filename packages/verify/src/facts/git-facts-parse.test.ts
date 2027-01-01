import { describe, expect, it } from 'vitest';

import { baseBranchFrom, hiddenFromStatus, splitLines } from './git-facts.pure.ts';

describe('success cases', () => {
  describe('hiddenFromStatus', () => {
    it('keeps the entries whose skip-worktree or assume-unchanged bit hides an edit from git status', () => {
      // ARRANGE
      const tags = 'H shown.ts\nS skipped.ts\nh assumed.ts\ns both.ts\nM unmerged.ts';
      // ACT
      const actual = hiddenFromStatus(tags);
      // ASSERT
      expect(actual).toEqual(['S skipped.ts', 'h assumed.ts', 's both.ts']);
    });
  });

  describe('baseBranchFrom', () => {
    it('prefers the remote head without its origin prefix', () => {
      // ARRANGE
      // ACT
      const actual = baseBranchFrom('origin/develop', 'trunk');
      // ASSERT
      expect(actual).toBe('develop');
    });
  });
});

describe('failure cases', () => {
  describe('baseBranchFrom', () => {
    it('falls back to the configured default branch, then to main', () => {
      // ARRANGE
      // ACT
      const actual = [baseBranchFrom(undefined, 'trunk'), baseBranchFrom('', ''), baseBranchFrom(undefined, undefined)];
      // ASSERT
      expect(actual).toEqual(['trunk', 'main', 'main']);
    });
  });
});

describe('edge cases', () => {
  describe('hiddenFromStatus', () => {
    it('reads no entries as nothing hidden', () => {
      // ARRANGE
      // ACT
      const actual = hiddenFromStatus('');
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('splitLines', () => {
    it('reads empty text as no lines and keeps a lone line', () => {
      // ARRANGE
      // ACT
      const actual = [splitLines(''), splitLines('a.ts')];
      // ASSERT
      expect(actual).toEqual([[], ['a.ts']]);
    });
  });
});
