import { describe, expect, it } from 'vitest';
import { codeSpan, publicSpan } from './safe-text.pure.ts';

describe('success cases', () => {
  it.each([
    ['a plain text', 'the check misses a link', '` the check misses a link `'],
    ['a mention', '@octocat look', '` @octocat look `'],
    ['issue references', '#12 GH-3 o/r#4', '` #12 GH-3 o/r#4 `'],
    ['an HTML comment', '<!-- hidden --> seen', '` <!-- hidden --> seen `'],
  ])('puts %s into a code span, where GitHub reads nothing of it', (_name, text, expected) => {
    // ARRANGE
    const given = text;
    // ACT
    const actual = codeSpan(given);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['a line break that would leave the quote block', 'a\n\n@octocat', '` a @octocat `'],
    ['other line separators', 'a\r\u2028\u2029b', '` a b `'],
    ['control and direction characters', 'a\u0007\u202eb', '` a b `'],
    ['one backtick that would end the span', 'a ` @octocat', '`` a ` @octocat ``'],
    ['two runs of backticks', '` a `` b', '``` ` a `` b ```'],
  ])('is not broken by %s', (_name, text, expected) => {
    // ARRANGE
    const given = text;
    // ACT
    const actual = codeSpan(given);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('cuts a very long text, so that the comment stays within what GitHub takes', () => {
    // ARRANGE
    const text = 'a'.repeat(5000);
    // ACT
    const actual = publicSpan(text, { homes: [], host: '', user: '' });
    // ASSERT
    expect(actual).toBe(`\` ${'a'.repeat(1000)}… \``);
  });
});
