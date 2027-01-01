import { describe, expect, it } from 'vitest';

import { writerIsAhead } from './writer.pure.ts';

describe('success cases', () => {
  describe('writerIsAhead', () => {
    it.each([
      ['0.3.0', '0.2.0'],
      ['1.0.0', '0.9.9'],
      ['0.2.1', '0.2.0'],
      ['0.10.0', '0.9.0'],
      ['0.2.0', '0.2.0-rc.1'],
    ])('says a repo last written by %s is ahead of binary %s', (writer, binary) => {
      // ARRANGE
      const ahead = true;
      // ACT
      const actual = writerIsAhead(writer, binary);
      // ASSERT
      expect(actual).toBe(ahead);
    });
  });
});

describe('failure cases', () => {
  describe('writerIsAhead', () => {
    it.each([
      ['0.2.0', '0.3.0'],
      ['0.9.0', '0.10.0'],
      ['0.2.0-rc.1', '0.2.0'],
    ])('lets a repo last written by %s through binary %s', (writer, binary) => {
      // ARRANGE
      const ahead = false;
      // ACT
      const actual = writerIsAhead(writer, binary);
      // ASSERT
      expect(actual).toBe(ahead);
    });

    it.each(['0.2', 'latest', '', 'v0.2.0'])('rejects the unparseable version %j', (writer) => {
      // ARRANGE
      const binary = '0.2.0';
      // ACT
      const attempt = () => writerIsAhead(writer, binary);
      // ASSERT
      expect(attempt).toThrow(/version/);
    });
  });
});

describe('edge cases', () => {
  describe('writerIsAhead', () => {
    it('passes an equal version', () => {
      // ARRANGE
      const version = '0.2.0';
      // ACT
      const actual = writerIsAhead(version, version);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('orders prerelease identifiers numerically', () => {
      // ARRANGE
      const newer = '1.0.0-rc.10';
      const older = '1.0.0-rc.9';
      // ACT
      const actual = writerIsAhead(newer, older);
      // ASSERT
      expect(actual).toBe(true);
    });

    it.each([
      ['0.3.0+abc', '0.2.0', true],
      ['0.2.0+abc', '0.2.0', false],
      ['0.2.0', '0.2.0+build.7', false],
      ['0.2.0-rc.1+sha.1', '0.2.0-rc.1', false],
    ])('ignores build metadata comparing %s with binary %s', (writer, binary, ahead) => {
      // ARRANGE
      const expected = ahead;
      // ACT
      const actual = writerIsAhead(writer, binary);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });
});
