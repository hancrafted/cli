import { describe, expect, it } from 'vitest';

import { idleFraction, timeoutScaleFor } from './timeout-scale.pure.ts';

describe('success cases', () => {
  describe('idleFraction', () => {
    it('is the idle share of all cpu time between two samples', () => {
      // ARRANGE
      const before = [{ idle: 100, busy: 100 }];
      const after = [{ idle: 150, busy: 150 }];
      // ACT
      const actual = idleFraction(before, after);
      // ASSERT
      expect(actual).toBe(0.5);
    });
  });

  describe('timeoutScaleFor', () => {
    it('grows as the machine gets busier', () => {
      // ARRANGE
      const idles = [0.5, 0.25, 0.1];
      // ACT
      const actual = idles.map((idle) => timeoutScaleFor(idle));
      // ASSERT
      expect(actual[0]).toBeLessThan(actual[1] ?? 0);
      expect(actual[1]).toBeLessThan(actual[2] ?? 0);
    });
  });
});

describe('failure cases', () => {
  describe('idleFraction', () => {
    it('reads a sample with no elapsed time as a fully idle machine', () => {
      // ARRANGE
      const sample = [{ idle: 10, busy: 10 }];
      // ACT
      const actual = idleFraction(sample, sample);
      // ASSERT
      expect(actual).toBe(1);
    });
  });
});

describe('edge cases', () => {
  describe('timeoutScaleFor', () => {
    it('stays at 1 on a mostly idle machine and caps the divisor at the floor on a saturated one', () => {
      // ARRANGE
      const idles = [1, 0.7, 0, -1];
      // ACT
      const actual = idles.map((idle) => timeoutScaleFor(idle));
      // ASSERT
      expect(actual.slice(0, 2)).toEqual([1, 1]);
      expect(actual[2]).toBeCloseTo(100 / 1.5, 5);
      expect(actual[3]).toBe(actual[2]);
    });
  });

  describe('idleFraction', () => {
    it('counts a core missing from the earlier sample as starting from zero', () => {
      // ARRANGE
      const after = [{ idle: 30, busy: 70 }];
      // ACT
      const actual = idleFraction([], after);
      // ASSERT
      expect(actual).toBe(0.3);
    });
  });
});
