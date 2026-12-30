import { describe, expect, it } from 'vitest';
import { endOfOutput } from './script-output.pure.ts';

describe('success cases', () => {
  it('keeps a short output with its lines and tabs', () => {
    // ARRANGE
    const output = 'first\n\tsecond\nüber 東京 🙂\n';
    // ACT
    const actual = endOfOutput(Buffer.from(output));
    // ASSERT
    expect(actual).toBe(output);
  });
});

describe('failure cases', () => {
  it.each([
    ['an escape', 'a\u001b[31mb', 'a [31mb'],
    ['a zero byte', 'a\u0000b', 'a b'],
    ['a lone carriage return', 'a\rb', 'a b'],
    ['a line separator', 'a\u2028b', 'a b'],
  ])('replaces %s by a space', (_name, output, expected) => {
    // ARRANGE
    const bytes = Buffer.from(output);
    // ACT
    const actual = endOfOutput(bytes);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each([
    ['a text direction', 'a\u202eb'],
    ['a zero-width space', 'a\u200bb'],
    ['a byte order mark', 'a\ufeffb'],
    ['a tag character', 'a\u{e0041}b'],
  ])('drops %s, so it splits no word', (_name, output) => {
    // ARRANGE
    const bytes = Buffer.from(output);
    // ACT
    const actual = endOfOutput(bytes);
    // ASSERT
    expect(actual).toBe('ab');
  });

  it('keeps the end of a long output, 20,000 characters at most', () => {
    // ARRANGE
    const output = `${'a'.repeat(30_000)}the end`;
    // ACT
    const actual = endOfOutput(Buffer.from(output));
    // ASSERT
    expect([actual.length, actual.slice(-8)]).toEqual([20_000, 'athe end']);
  });

  it('never starts with half a character', () => {
    // ARRANGE
    const output = `${'🙂'.repeat(15_000)}x`;
    // ACT
    const actual = endOfOutput(Buffer.from(output));
    // ASSERT
    expect(actual).toBe(`${'🙂'.repeat(9_999)}x`);
  });

  it('writes a Windows line end as a line end', () => {
    // ARRANGE
    const output = 'a\r\nb\r\n';
    // ACT
    const actual = endOfOutput(Buffer.from(output));
    // ASSERT
    expect(actual).toBe('a\nb\n');
  });
});
