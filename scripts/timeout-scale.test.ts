import { describe, expect, it } from 'vitest';

import { timeoutScaleFrom } from './timeout-scale.ts';

describe('success cases', () => {
  describe('timeoutScaleFrom', () => {
    it('reads the scale verify puts in the environment', () => {
      // ARRANGE
      const values = ['1', '2', '3.5'];
      // ACT
      const actual = values.map((value) => timeoutScaleFrom(value));
      // ASSERT
      expect(actual).toEqual([1, 2, 3.5]);
    });
  });
});

describe('failure cases', () => {
  describe('timeoutScaleFrom', () => {
    it('ignores a value that is not a number and keeps the timeouts as they are', () => {
      // ARRANGE
      const junk = [undefined, '', 'abc', 'NaN', 'Infinity', '2x'];
      // ACT
      const actual = junk.map((value) => timeoutScaleFrom(value));
      // ASSERT
      expect(actual).toEqual(junk.map(() => 1));
    });

    it('never shortens a timeout', () => {
      // ARRANGE
      const shrinking = ['0', '0.5', '-3'];
      // ACT
      const actual = shrinking.map((value) => timeoutScaleFrom(value));
      // ASSERT
      expect(actual).toEqual(shrinking.map(() => 1));
    });
  });
});

describe('edge cases', () => {
  describe('timeoutScaleFrom', () => {
    it('caps the scale so a timeout stays below the 32-bit limit of a timer', () => {
      // ARRANGE
      const absurd = '1e9';
      // ACT
      const actual = timeoutScaleFrom(absurd);
      // ASSERT
      expect(actual).toBe(100);
    });

    it('accepts a scale of exactly 1 and surrounding spaces', () => {
      // ARRANGE
      const values = ['1', ' 2 '];
      // ACT
      const actual = values.map((value) => timeoutScaleFrom(value));
      // ASSERT
      expect(actual).toEqual([1, 2]);
    });
  });
});
