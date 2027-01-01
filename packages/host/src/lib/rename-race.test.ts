import { mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { nodeFs, renameThrough } from './node-fs.impure.ts';

const renameThatSeesTheSourceAppearTooLate = renameThrough((from, to) => {
  try {
    renameSync(from, to);
  } finally {
    writeFileSync(from, 'made again by another process');
  }
});

let root: string;

const at = (...segments: string[]): AbsolutePath => join(root, ...segments) as AbsolutePath;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'host-rename-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('nodeFs.rename', () => {
    it('moves a file into another folder', () => {
      // ARRANGE
      mkdirSync(at('folder'));
      writeFileSync(at('file'), 'x');
      // ACT
      const actual = nodeFs.rename(at('file'), at('folder', 'file'));
      // ASSERT
      expect(actual).toBe('renamed');
      expect(nodeFs.read(at('folder', 'file'))).toEqual({ kind: 'text', text: 'x' });
    });
  });
});

describe('failure cases', () => {
  describe('nodeFs.rename', () => {
    it('throws ENOENT when the folder of the target does not exist', () => {
      // ARRANGE
      writeFileSync(at('file'), 'x');
      // ACT
      const attempt = () => nodeFs.rename(at('file'), at('nope', 'file'));
      // ASSERT
      expect(attempt).toThrow('ENOENT');
    });
  });
});

describe('edge cases', () => {
  describe('renameThrough', () => {
    it('answers missing when another process makes the source again right after the rename failed', () => {
      // ARRANGE
      const from = at('owner.json');
      // ACT
      const actual = renameThatSeesTheSourceAppearTooLate(from, at('released'));
      // ASSERT
      expect(actual).toBe('missing');
      expect(readdirSync(root)).toEqual(['owner.json']);
    });
  });
});
