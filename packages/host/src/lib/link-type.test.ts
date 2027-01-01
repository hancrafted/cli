import {
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { linkTypeOf } from './link-type.pure.ts';
import { linkThrough, nodeFs } from './node-fs.impure.ts';

function windowsRulesSymlink(target: string, path: string, type: 'file' | 'junction'): void {
  const resolved = isAbsolute(target) ? target : join(dirname(path), target);
  const directory = statSync(resolved, { throwIfNoEntry: false })?.isDirectory() === true;
  if ((type === 'junction') !== directory) throw new Error(`Windows cannot make a ${type} link to this target`);
  symlinkSync(target, path);
}

const windowsLink = linkThrough(windowsRulesSymlink);

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'host-link-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('linkTypeOf', () => {
    it('makes a link to a file a file link, which Windows resolves to the file and keeps relative', () => {
      // ARRANGE
      const targetIsDirectory = false;
      // ACT
      const actual = linkTypeOf(targetIsDirectory);
      // ASSERT
      expect(actual).toBe('file');
    });

    it('makes a link to a directory a junction, which Windows creates without elevation', () => {
      // ARRANGE
      const targetIsDirectory = true;
      // ACT
      const actual = linkTypeOf(targetIsDirectory);
      // ASSERT
      expect(actual).toBe('junction');
    });
  });

  describe('nodeFs.link', () => {
    it('writes the relative target it was given and the link reads through to a file', () => {
      // ARRANGE
      mkdirSync(join(root, 'adrs'));
      mkdirSync(join(root, 'rules'));
      writeFileSync(join(root, 'adrs', 'one.md'), 'one');
      const path = join(root, 'rules', 'one.md') as AbsolutePath;
      // ACT
      nodeFs.link('../adrs/one.md', path);
      // ASSERT
      expect(readlinkSync(path)).toBe('../adrs/one.md');
      expect(nodeFs.read(path)).toEqual({ kind: 'text', text: 'one' });
    });
  });

  describe('linkThrough a symlink call that follows Windows link rules', () => {
    it('links a file target as a file link, never a junction', () => {
      // ARRANGE
      mkdirSync(join(root, 'adrs'));
      mkdirSync(join(root, 'rules'));
      writeFileSync(join(root, 'adrs', 'one.md'), 'one');
      const path = join(root, 'rules', 'one.md') as AbsolutePath;
      // ACT
      windowsLink('../adrs/one.md', path);
      // ASSERT
      expect(nodeFs.read(path)).toEqual({ kind: 'text', text: 'one' });
    });

    it('links a directory target as a junction', () => {
      // ARRANGE
      mkdirSync(join(root, 'folder'));
      const path = join(root, 'alias') as AbsolutePath;
      // ACT
      windowsLink('folder', path);
      // ASSERT
      expect(nodeFs.kindOf(path, true)).toBe('directory');
    });
  });
});

describe('failure cases', () => {
  describe('nodeFs.link', () => {
    it('refuses a path that is already taken', () => {
      // ARRANGE
      writeFileSync(join(root, 'taken'), 'x');
      // ACT
      const attempt = () => nodeFs.link('elsewhere', join(root, 'taken') as AbsolutePath);
      // ASSERT
      expect(attempt).toThrow();
    });
  });
});

describe('edge cases', () => {
  describe('nodeFs.link', () => {
    it('links a target that does not exist yet, as a file link', () => {
      // ARRANGE
      const path = join(root, 'dangling') as AbsolutePath;
      // ACT
      nodeFs.link('missing.md', path);
      // ASSERT
      expect(readlinkSync(path)).toBe('missing.md');
    });

    it('links a directory', () => {
      // ARRANGE
      mkdirSync(join(root, 'folder'));
      const path = join(root, 'alias') as AbsolutePath;
      // ACT
      nodeFs.link('folder', path);
      // ASSERT
      expect(nodeFs.kindOf(path, true)).toBe('directory');
    });
  });
});
