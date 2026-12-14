import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { digester } from './digest.pure.ts';
import { treeDigest } from './tree.pure.ts';

const digest = digester(memoryPorts().hash);

describe('success cases', () => {
  describe('treeDigest', () => {
    it('does not depend on the order the files are listed in', () => {
      // ARRANGE
      const left = treeDigest(
        [
          ['a', '1'],
          ['b', '2'],
        ],
        digest,
      );
      // ACT
      const right = treeDigest(
        [
          ['b', '2'],
          ['a', '1'],
        ],
        digest,
      );
      // ASSERT
      expect(right).toBe(left);
    });

    it('folds CRLF to LF, so a Windows checkout is not an edit', () => {
      // ARRANGE
      const lf = treeDigest([['a', 'x\ny\n']], digest);
      // ACT
      const crlf = treeDigest([['a', 'x\r\ny\r\n']], digest);
      // ASSERT
      expect(crlf).toBe(lf);
    });
  });
});

describe('failure cases', () => {
  describe('treeDigest', () => {
    it.each([
      [
        'an edited file',
        [
          ['a', '1'],
          ['b', '3'],
        ],
      ],
      [
        'a renamed file',
        [
          ['a', '1'],
          ['c', '2'],
        ],
      ],
      ['a missing file', [['a', '1']]],
      [
        'an added file',
        [
          ['a', '1'],
          ['b', '2'],
          ['c', ''],
        ],
      ],
    ] as const)('changes with %s', (_name, files) => {
      // ARRANGE
      const base = treeDigest(
        [
          ['a', '1'],
          ['b', '2'],
        ],
        digest,
      );
      // ACT
      const changed = treeDigest(files, digest);
      // ASSERT
      expect(changed).not.toBe(base);
    });
  });
});

describe('edge cases', () => {
  describe('treeDigest', () => {
    it('digests an empty folder, which differs from a folder holding one empty file', () => {
      // ARRANGE
      const empty = treeDigest([], digest);
      // ACT
      const oneEmpty = treeDigest([['a', '']], digest);
      // ASSERT
      expect(oneEmpty).not.toBe(empty);
    });
  });
});
