import { describe, expect, it } from 'vitest';

import { noteOf } from './note.pure.ts';

describe('success cases', () => {
  it('returns the note without its line end', () => {
    // ARRANGE
    const text = 'buy milk\n';
    // ACT
    const actual = noteOf(text);
    // ASSERT
    expect(actual).toBe('buy milk');
  });
});

describe('failure cases', () => {
  it('returns nothing for a file with only blank lines', () => {
    // ARRANGE
    const text = '\n \n';
    // ACT
    const actual = noteOf(text);
    // ASSERT
    expect(actual).toBe('');
  });
});

describe('edge cases', () => {
  it('keeps the spaces inside a note', () => {
    // ARRANGE
    const text = ' a  b ';
    // ACT
    const actual = noteOf(text);
    // ASSERT
    expect(actual).toBe('a  b');
  });
});
