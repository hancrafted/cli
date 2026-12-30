import { describe, expect, it } from 'vitest';
import { isRight } from './expected.pure.ts';
import type { Expectation } from './score.types.ts';

const oneDomain: Expectation = { must: ['eval'], may: ['eval'] };
const twoDomains: Expectation = { must: ['skills'], may: ['eval', 'skills'] };
const none: Expectation = { must: ['none'], may: ['none'] };

describe('success cases', () => {
  it.each<[string, Expectation, string[]]>([
    ['the one domain', oneDomain, ['eval']],
    ['the main domain alone', twoDomains, ['skills']],
    ['both domains', twoDomains, ['skills', 'eval']],
    ['none', none, ['none']],
  ])('takes %s', (_what, expected, named) => {
    // ARRANGE
    const given = expected;
    // ACT
    const actual = isRight(named, given);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it.each<[string, Expectation, string[]]>([
    ['another domain', oneDomain, ['skills']],
    ['a domain too many', oneDomain, ['eval', 'skills']],
    ['the second domain without the main one', twoDomains, ['eval']],
    ['a domain where none is right', none, ['eval']],
    ['none where a domain is right', oneDomain, ['none']],
    ['no label at all', oneDomain, []],
  ])('does not take %s', (_what, expected, named) => {
    // ARRANGE
    const given = expected;
    // ACT
    const actual = isRight(named, given);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('takes no label where nothing must be named', () => {
    // ARRANGE
    const expected = { must: [], may: ['security'] };
    // ACT
    const actual = isRight([], expected);
    // ASSERT
    expect(actual).toBe(true);
  });
});
