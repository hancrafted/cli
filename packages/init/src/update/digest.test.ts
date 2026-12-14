import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { digest } from './digest.pure.ts';

const reference = (text: string): string => `sha256:${createHash('sha256').update(text).digest('hex')}`;

describe('success cases', () => {
  describe('digest', () => {
    it.each(['', 'abc', 'a\nb\n', 'é — 日本語', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(1000)])(
      'matches the platform sha256 of %j',
      (text) => {
        // ARRANGE
        const expected = reference(text);
        // ACT
        const actual = digest(text);
        // ASSERT
        expect(actual).toBe(expected);
      },
    );

    it('is the same for CRLF and LF text', () => {
      // ARRANGE
      const lf = 'one\ntwo\n';
      const crlf = 'one\r\ntwo\r\n';
      // ACT
      const actual = digest(crlf);
      // ASSERT
      expect(actual).toBe(digest(lf));
    });
  });
});

describe('failure cases', () => {
  describe('digest', () => {
    it('tells different text apart', () => {
      // ARRANGE
      const first = 'one\n';
      const second = 'two\n';
      // ACT
      const actual = digest(first);
      // ASSERT
      expect(actual).not.toBe(digest(second));
    });
  });
});

describe('edge cases', () => {
  describe('digest', () => {
    it('keeps a lone carriage return', () => {
      // ARRANGE
      const lone = 'one\rtwo';
      const folded = 'one\ntwo';
      // ACT
      const actual = digest(lone);
      // ASSERT
      expect(actual).not.toBe(digest(folded));
    });

    it('keeps blank lines', () => {
      // ARRANGE
      const plain = 'a\nb';
      const spaced = 'a\n\nb';
      // ACT
      const actual = digest(plain);
      // ASSERT
      expect(actual).not.toBe(digest(spaced));
    });
  });
});
