import { describe, expect, it } from 'vitest';

import { isDenied, plainText, sentencesIn } from './sentences.pure.ts';

describe('success cases', () => {
  it('splits a text at the ends of its sentences and lines, without its markup', () => {
    // ARRANGE
    const text = 'It is **closed**. Set `x`?\n\nNo.';

    // ACT
    const actual = sentencesIn(plainText(text));

    // ASSERT
    expect(actual).toEqual(['It is closed.', 'Set x?', 'No.']);
  });
});

describe('failure cases', () => {
  it.each([
    ['I would not set ', ''],
    ["I didn't propose the label ", ''],
    ['A wish rather than ', ''],
    ['', " doesn't fit"],
  ])('takes a word between "%s" and "%s" for denied', (before, behind) => {
    // ARRANGE
    const expected = true;

    // ACT
    const actual = isDenied(before, behind);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('takes a word behind a denied one for not denied', () => {
    // ARRANGE
    const before = 'not a fault but a ';

    // ACT
    const actual = isDenied(before, '.');

    // ASSERT
    expect(actual).toBe(false);
  });
});
