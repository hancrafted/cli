import { describe, expect, it } from 'vitest';

import { lockedSources, rewriteConfig } from './adopter-eval-mirror.ts';

describe('success cases', () => {
  describe('lockedSources', () => {
    it('lists each source and commit once', () => {
      // ARRANGE
      const lock = JSON.stringify({
        skills: {
          a: { source: 'o/one', commit: 'c1' },
          b: { source: 'o/one', commit: 'c1' },
          c: { source: 'o/two', commit: 'c2' },
          d: { source: 'o/one', commit: 'c3' },
        },
      });

      // ACT
      const found = lockedSources(lock);

      // ASSERT
      expect(found).toEqual([
        { source: 'o/one', commit: 'c1' },
        { source: 'o/one', commit: 'c3' },
        { source: 'o/two', commit: 'c2' },
      ]);
    });
  });

  describe('rewriteConfig', () => {
    it('writes a git config that routes every github https url to the mirror folder', () => {
      // ARRANGE
      const mirror = '/cache/mirror';

      // ACT
      const config = rewriteConfig(mirror);

      // ASSERT
      expect(config).toBe('[url "/cache/mirror/"]\n\tinsteadOf = https://github.com/\n');
    });
  });
});

describe('failure cases', () => {
  describe('lockedSources', () => {
    it('throws on text that is not a lock', () => {
      // ARRANGE
      const text = 'not json';

      // ACT
      const read = () => lockedSources(text);

      // ASSERT
      expect(read).toThrow();
    });
  });
});

describe('edge cases', () => {
  describe('lockedSources', () => {
    it('lists nothing for a lock without skills', () => {
      // ARRANGE
      const lock = JSON.stringify({ skills: {} });

      // ACT
      const found = lockedSources(lock);

      // ASSERT
      expect(found).toEqual([]);
    });
  });
});
