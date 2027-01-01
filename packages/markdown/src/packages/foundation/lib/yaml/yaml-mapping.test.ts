import { describe, expect, it } from 'vitest';

import { isMapping } from './yaml-mapping.pure';

describe('success cases', () => {
  describe('isMapping', () => {
    it('accepts a plain object', () => {
      // ARRANGE
      const value: unknown = { frontmatter: { rules: [] } };
      // ACT
      const actual = isMapping(value);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('isMapping', () => {
    it('rejects a scalar', () => {
      // ARRANGE
      const value: unknown = 'nope';
      // ACT
      const actual = isMapping(value);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects undefined', () => {
      // ARRANGE
      const value: unknown = undefined;
      // ACT
      const actual = isMapping(value);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('isMapping', () => {
    it('rejects an array', () => {
      // ARRANGE
      const value: unknown = ['one', 'two'];
      // ACT
      const actual = isMapping(value);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects null', () => {
      // ARRANGE
      const value: unknown = null;
      // ACT
      const actual = isMapping(value);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
