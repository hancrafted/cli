import type { NumberRange } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SHAPE_CHECKS } from './shape-checks.pure.ts';

const wayOutOf = (value: unknown, range: NumberRange): string | undefined =>
  SHAPE_CHECKS.number(value, ['size'], range).faults[0]?.wayOut;

describe('success cases', () => {
  it('takes a number at each end of its range, and a fraction where the range allows one', () => {
    // ARRANGE
    const answers = [
      { value: 1, range: { least: 1, most: 100, whole: true } },
      { value: 100, range: { least: 1, most: 100, whole: true } },
      { value: 62.5, range: { least: 1 } },
    ];

    // ACT
    const actual = answers.map(({ value, range }) => SHAPE_CHECKS.number(value, ['size'], range));

    // ASSERT
    expect(actual).toEqual(answers.map(({ value }) => ({ value, faults: [] })));
  });
});

describe('failure cases', () => {
  it.each([
    [62.5, { least: 1, most: 100, whole: true }, 'must be a whole number from 1 to 100'],
    [0, { least: 1, whole: true }, 'must be a whole number from 1'],
    [101, { least: 0, most: 100 }, 'must be a number from 0 to 100'],
    [Infinity, { least: 0 }, 'must be a number from 0'],
    ['3', { least: 1 }, 'must be a number from 1'],
    [1, { least: 0, most: 0 }, 'must be 0'],
  ])('refuses %s and says what the number must be', (value, range, expected) => {
    // ARRANGE
    const given = value;

    // ACT
    const actual = wayOutOf(given, range);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('answers a value of the right type beside each fault, so that a section can go on with its checks', () => {
    // ARRANGE
    const key = ['any'];
    const expected = [{}, '', false, 1, 'docs', [], ''];

    // ACT
    const actual = [
      SHAPE_CHECKS.record(7, key, 'any'),
      SHAPE_CHECKS.text(7, key),
      SHAPE_CHECKS.flag(7, key),
      SHAPE_CHECKS.number('7', key, { least: 1 }),
      SHAPE_CHECKS.choice(7, key, ['docs', 'code']),
      SHAPE_CHECKS.list(7, key, SHAPE_CHECKS.text),
      SHAPE_CHECKS.folder(7, key),
    ];

    // ASSERT
    expect(actual.map(({ value }) => value)).toEqual(expected);
    expect(actual.map(({ faults }) => faults.length)).toEqual(expected.map(() => 1));
  });
});
