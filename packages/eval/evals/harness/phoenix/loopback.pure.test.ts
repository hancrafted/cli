import { describe, expect, it } from 'vitest';
import { assertLoopback, PHOENIX_URL } from './loopback.pure.ts';

describe('assertLoopback', () => {
  describe('success cases', () => {
    it.each([PHOENIX_URL, 'http://localhost:6006', 'http://[::1]:6006', 'http://127.0.0.1:41234'])(
      'accepts %s',
      (url) => {
        // ACT
        const checked = assertLoopback(url);

        // ASSERT
        expect(checked).toBe(url);
      },
    );
  });

  describe('failure cases', () => {
    it.each(['https://app.phoenix.arize.com', 'http://10.0.0.5:6006', 'http://127.0.0.1.example.com:6006', 'nonsense'])(
      'refuses %s, because traces carry prompts and emails and Phoenix stays on loopback',
      (url) => {
        // ACT
        const check = () => assertLoopback(url);

        // ASSERT
        expect(check).toThrow(/loopback/);
      },
    );
  });
});
