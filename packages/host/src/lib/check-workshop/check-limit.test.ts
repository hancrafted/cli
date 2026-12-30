import { describe, expect, it } from 'vitest';
import { timeForCheck } from './check-limit.pure.ts';

const LONGEST = 2_147_483_647;

describe('success cases', () => {
  it.each([1, 0.4, 600_000, LONGEST])('gives a check the %d ms that the caller has', (milliseconds) => {
    // ARRANGE
    const limit = { milliseconds };
    // ACT
    const actual = timeForCheck(limit);
    // ASSERT
    expect(actual).toBe(milliseconds);
  });
});

describe('failure cases', () => {
  it('refuses a time that is no number', () => {
    // ARRANGE
    const limit = { milliseconds: Number.NaN };
    // ACT
    const act = () => timeForCheck(limit);
    // ASSERT
    expect(act).toThrow('the time for a check is no number');
  });
});

describe('edge cases', () => {
  it.each([undefined, { milliseconds: LONGEST + 1 }, { milliseconds: Number.POSITIVE_INFINITY }])(
    'gives at most what a timer can wait for %o',
    (limit) => {
      // ARRANGE
      const expected = LONGEST;
      // ACT
      const actual = timeForCheck(limit);
      // ASSERT
      expect(actual).toBe(expected);
    },
  );

  it.each([0, -5])('leaves no time when the caller has %d ms', (milliseconds) => {
    // ARRANGE
    const limit = { milliseconds };
    // ACT
    const actual = timeForCheck(limit);
    // ASSERT
    expect(actual).toBe(milliseconds);
  });
});
