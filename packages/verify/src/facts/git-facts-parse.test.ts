import { describe, expect, it } from 'vitest';
import { baseBranchFrom, pushedCommitsOf, pushedRefsOf, splitLines } from './git-facts.pure.ts';

describe('success cases', () => {
  describe('pushedRefsOf', () => {
    it('reads the remote refs of the pre-push stdin', () => {
      // ARRANGE
      const stdin = 'refs/heads/a 1 refs/heads/main 2\n\nrefs/heads/b 3 refs/heads/b 4\n';
      // ACT
      const actual = pushedRefsOf(stdin);
      // ASSERT
      expect(actual).toEqual(['refs/heads/main', 'refs/heads/b']);
    });
  });

  describe('pushedCommitsOf', () => {
    it('reads the local commit of each line of the pre-push stdin', () => {
      // ARRANGE
      const stdin = `refs/heads/a ${'1'.repeat(40)} refs/heads/main ${'2'.repeat(40)}\n\nrefs/heads/b ${'3'.repeat(40)} refs/heads/b ${'0'.repeat(40)}\n`;
      // ACT
      const actual = pushedCommitsOf(stdin);
      // ASSERT
      expect(actual).toEqual(['1'.repeat(40), '3'.repeat(40)]);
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
  describe('pushedCommitsOf', () => {
    it('skips a deletion, which pushes no commit, and a line that names no commit', () => {
      // ARRANGE
      const stdin = `(delete) ${'0'.repeat(40)} refs/heads/gone ${'4'.repeat(40)}\nrefs/heads/x\n`;
      // ACT
      const actual = pushedCommitsOf(stdin);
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
      expect(pushedRefsOf('')).toEqual([]);
    });
  });
});
