import { describe, expect, it } from 'vitest';
import { codeBlock } from './code-block.pure.ts';

const NAMES = { homes: ['/Users/octo'], host: 'octo-mac', user: 'octo' };

describe('success cases', () => {
  it('puts the text between two fences of three backticks', () => {
    // ARRANGE
    const text = 'test -e done\nexit 20\n';
    // ACT
    const actual = codeBlock(text, NAMES);
    // ASSERT
    expect(actual).toEqual(['```', 'test -e done', 'exit 20', '```']);
  });
});

describe('failure cases', () => {
  it('makes the fence longer than each run of backticks, so that the text cannot end the block', () => {
    // ARRANGE
    const text = 'echo 1\n`````\n@octocat closes #1';
    // ACT
    const actual = codeBlock(text, NAMES);
    // ASSERT
    expect([actual[0], actual.at(-1)]).toEqual(['``````', '``````']);
  });

  it('leaves out characters that nobody sees, and ends each line at a carriage return', () => {
    // ARRANGE
    const text = 'a\u0007\u202Eb\rc';
    // ACT
    const actual = codeBlock(text, NAMES);
    // ASSERT
    expect(actual).toEqual(['```', 'ab', 'c', '```']);
  });
});

describe('edge cases', () => {
  it('keeps the end of a text that is too long', () => {
    // ARRANGE
    const text = 'abcdefgh';
    // ACT
    const actual = codeBlock(text, NAMES, 3);
    // ASSERT
    expect(actual).toEqual(['```', '…fgh', '```']);
  });
});
