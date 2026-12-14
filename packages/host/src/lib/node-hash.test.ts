import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from './memory-ports.impure.ts';
import { nodeHash } from './node-hash.impure.ts';

const reference = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

const INPUTS = ['', 'abc', 'a\nb\n', 'é — 日本語', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(1000)];

describe('success cases', () => {
  describe.each([
    ['node', nodeHash],
    ['memory', memoryPorts().hash],
  ])('%s hash', (_name, hash) => {
    it.each(INPUTS)('matches node:crypto sha256 of %j', (text) => {
      // ARRANGE
      const expected = reference(text);
      // ACT
      const actual = hash.sha256(text);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });
});

describe('failure cases', () => {
  describe('nodeHash', () => {
    it('tells different text apart', () => {
      // ARRANGE
      const first = 'one';
      // ACT
      const actual = nodeHash.sha256(first);
      // ASSERT
      expect(actual).not.toBe(nodeHash.sha256('two'));
    });
  });
});

describe('edge cases', () => {
  describe('nodeHash', () => {
    it('keeps CRLF and LF text apart', () => {
      // ARRANGE
      const crlf = 'a\r\nb';
      // ACT
      const actual = nodeHash.sha256(crlf);
      // ASSERT
      expect(actual).not.toBe(nodeHash.sha256('a\nb'));
    });
  });
});
