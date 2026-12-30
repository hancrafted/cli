import { describe, expect, inject, it } from 'vitest';
import { readAnswer } from './answer.pure.ts';

const ONE_SECOND = Math.round(1000 * inject('timeoutScale'));

describe('success cases', () => {
  it.each([
    ['alone', '{"a":{"b":1}}'],
    ['in a code fence', 'Here it is:\n```json\n{"a":{"b":1}}\n```\n'],
    ['after another object', 'The config says {"a":0}. My answer: {"a":{"b":1}}'],
    ['after a pair of braces that holds no object', 'I looked at {name}.\n{"a":{"b":1}}'],
    ['before a pair of braces that holds no object', '{"a":{"b":1}}\nI looked at {name}.'],
    ['before closing words', '{"a":{"b":1}} Done }'],
  ])('takes the last JSON object %s', (_how, output) => {
    // ARRANGE
    const expected = { object: { a: { b: 1 } }, unclosed: false };
    // ACT
    const actual = readAnswer(output);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    '',
    'no object at all',
    '["a"]',
    '{"a": }',
    'error: rate limit',
    '{"state":"done","why":because,"answer":{"fields":{}}}',
    '{state: done, answer: {"fields":{}}}',
    '{"fields":{}}\nCorrection: {"fields":{"type":because}}',
  ])('finds no object in %j', (output) => {
    // ARRANGE
    const none = { object: undefined, unclosed: false };
    // ACT
    const actual = readAnswer(output);
    // ASSERT
    expect(actual).toEqual(none);
  });

  it.each([
    '{"state":"done","answer":{"fields":{}}',
    'a { b\n{"fields":{}}',
    '{"fields":{}}\nCorrection: {"fields":{',
    '{"fields":"}',
  ])('finds no object and something that is never closed in %j', (output) => {
    // ARRANGE
    const none = { object: undefined, unclosed: true };
    // ACT
    const actual = readAnswer(output);
    // ASSERT
    expect(actual).toEqual(none);
  });
});

describe('edge cases', () => {
  it.each([
    ['opening braces', '{'.repeat(1_000_000)],
    ['pairs of braces', '{}'.repeat(500_000)],
    ['broken objects', '{"a"}'.repeat(500_000)],
    ['texts that do not end', '{"'.repeat(1_000_000)],
  ])('reads an answer of a million %s in under a second', { timeout: ONE_SECOND }, (_what, output) => {
    // ARRANGE
    const answer = `${output}\n`;
    // ACT
    const { object = {} } = readAnswer(answer);
    // ASSERT
    expect(object).toEqual({});
  });

  it('reads a brace inside a text as part of the text', () => {
    // ARRANGE
    const expected = { quote: 'a } and a { and a " mark' };
    // ACT
    const { object } = readAnswer(`${JSON.stringify(expected)}\nDone.`);
    // ASSERT
    expect(object).toEqual(expected);
  });
});
