import { describe, expect, it } from 'vitest';
import { filledIn, filledInCompletely, refuseUndefinedWords } from './words.ts';

describe('success cases', () => {
  it('puts the value of each word in its place and leaves open text alone', () => {
    // ARRANGE
    const words = { topic: '1234', 'main in full': '5678' };

    // ACT
    const text = filledInCompletely('{{topic}} since {{main in full}} ({{any}}s)', words);

    // ASSERT
    expect(text).toBe('1234 since 5678 ({{any}}s)');
  });
});

describe('failure cases', () => {
  it('refuses a word that nobody defines', () => {
    // ARRANGE
    const words = { topic: '1234' };

    // ACT
    const fill = () => filledInCompletely('push {{topik}}', words);

    // ASSERT
    expect(fill).toThrow('nobody defines {{topik}}');
  });

  it('refuses an expected text with such a word that the command did not write', () => {
    // ARRANGE
    const expected = 'pushed {{topik}}';

    // ACT
    const compare = () => refuseUndefinedWords(expected, 'pushed 1234');

    // ASSERT
    expect(compare).toThrow('{{topik}}, which nobody defines');
  });
});

describe('edge cases', () => {
  it('accepts braces that the command itself wrote', () => {
    // ARRANGE
    const written = 'the prompt is {{message}}';

    // ACT
    const compare = () => refuseUndefinedWords(filledIn(written, {}), written);

    // ASSERT
    expect(compare).not.toThrow();
  });
});
