import { describe, expect, it } from 'vitest';

import { unifiedDiff } from './diff.pure.ts';

describe('success cases', () => {
  describe('unifiedDiff', () => {
    it('marks a changed line as a removal and an addition', () => {
      // ARRANGE
      const from = 'a\nb\nc\n';
      const to = 'a\nB\nc\n';
      // ACT
      const lines = unifiedDiff(from, to);
      // ASSERT
      expect(lines).toEqual([' a', '-b', '+B', ' c']);
    });

    it('shows an addition to an empty text', () => {
      // ARRANGE
      const to = 'x\ny\n';
      // ACT
      const lines = unifiedDiff('', to);
      // ASSERT
      expect(lines).toEqual(['+x', '+y']);
    });
  });
});

describe('failure cases', () => {
  describe('unifiedDiff', () => {
    it('shows every line of the current text as removed when the shipped text is empty', () => {
      // ARRANGE
      const from = 'x\ny\n';
      // ACT
      const lines = unifiedDiff(from, '');
      // ASSERT
      expect(lines).toEqual(['-x', '-y']);
    });
  });
});

describe('edge cases', () => {
  describe('unifiedDiff', () => {
    it('is empty for equal texts and elides unchanged runs beyond three lines of context', () => {
      // ARRANGE
      const long = Array.from({ length: 20 }, (_, index) => `line ${index}`);
      const changed = long.map((line, index) => (index === 10 ? 'other' : line));
      // ACT
      const same = unifiedDiff(long.join('\n'), long.join('\n'));
      const lines = unifiedDiff(long.join('\n'), changed.join('\n'));
      // ASSERT
      expect(same).toEqual([]);
      expect(lines).toContain('-line 10');
      expect(lines).not.toContain(' line 0');
    });
  });
});
