import { describe, expect, it } from 'vitest';
import { lastJsonObject } from './answer.pure.ts';

describe('success cases', () => {
  it.each([
    ['alone', '{"a":{"b":1}}'],
    ['in a code fence', 'Here it is:\n```json\n{"a":{"b":1}}\n```\n'],
    ['after another object', 'The config says {"a":0}. My answer: {"a":{"b":1}}'],
    ['after a brace that opens nothing', 'a { b\n{"a":{"b":1}}'],
    ['before closing words', '{"a":{"b":1}} Done }'],
  ])('takes the last JSON object %s', (_how, output) => {
    // ARRANGE
    const expected = { a: { b: 1 } };
    // ACT
    const actual = lastJsonObject(output);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(['', 'no object at all', '["a"]', '{"a": }', 'error: rate limit'])('finds no object in %j', (output) => {
    // ARRANGE
    const none = undefined;
    // ACT
    const actual = lastJsonObject(output);
    // ASSERT
    expect(actual).toBe(none);
  });
});

describe('edge cases', () => {
  it('reads a brace inside a text as part of the text', () => {
    // ARRANGE
    const expected = { quote: 'a } and a { and a " mark' };
    // ACT
    const actual = lastJsonObject(`${JSON.stringify(expected)}`);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});
