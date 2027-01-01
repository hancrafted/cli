import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { digester } from './digest.pure.ts';

const digest = digester(memoryPorts().hash);

describe('success cases', () => {
  describe('digest', () => {
    it('prefixes the sha256 hex of the text', () => {
      // ARRANGE
      const text = 'abc';
      // ACT
      const actual = digest(text);
      // ASSERT
      expect(actual).toBe('sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });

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
