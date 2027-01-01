import { describe, expect, it } from 'vitest';

import { assertLoopback, PHOENIX_URL } from './loopback.pure.ts';

describe('success cases', () => {
  it.each([PHOENIX_URL, 'http://localhost:6006', 'http://[::1]:6006'])('accepts %s', (url) => {
    // ARRANGE
    const expected = url;

    // ACT
    const checked = assertLoopback(url);

    // ASSERT
    expect(checked).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['https://app.phoenix.arize.com', 'http://10.0.0.5:6006', 'http://127.0.0.1.example.com:6006', 'nonsense'])(
    'refuses %s, because traces carry prompts and emails and Phoenix stays on loopback',
    (url) => {
      // ARRANGE
      const refusal = /loopback/;

      // ACT
      const check = () => assertLoopback(url);

      // ASSERT
      expect(check).toThrow(refusal);
    },
  );
});

describe('edge cases', () => {
  it('accepts a loopback address on a port other than Phoenix', () => {
    // ARRANGE
    const url = 'http://127.0.0.1:41234';

    // ACT
    const checked = assertLoopback(url);

    // ASSERT
    expect(checked).toBe(url);
  });
});
