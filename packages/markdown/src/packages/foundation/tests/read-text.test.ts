import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readTextAt, readTextIn } from '../read-text.ts';

let root = '';

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'foundation-read-'));
  mkdirSync(join(root, 'docs'), { recursive: true });

  writeFileSync(join(root, 'docs', 'plain.md'), 'original\n');
  writeFileSync(join(root, 'docs', 'memoised.md'), 'first\n');
  writeFileSync(join(root, 'at-a-location.yaml'), 'key: value\n');
  mkdirSync(join(root, 'docs', 'a-directory.md'), { recursive: true });
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('the gate reader', () => {
    it('answers the bytes of a file inside a tree', () => {
      // ARRANGE
      const expected = { kind: 'text', text: 'original\n' };
      // ACT
      const actual = readTextIn(root, 'docs/plain.md');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers the bytes of a file named by one location', () => {
      // ARRANGE
      const expected = { kind: 'text', text: 'key: value\n' };
      // ACT
      const actual = readTextAt(join(root, 'at-a-location.yaml'));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('the gate reader', () => {
    it('answers absent for a path with nothing at it, rather than throwing', () => {
      // ARRANGE
      const expected = { kind: 'absent', location: join(root, 'docs', 'never-written.md') };
      // ACT
      const actual = readTextIn(root, 'docs/never-written.md');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers unreadable for a directory standing where a file was expected', () => {
      // ARRANGE
      const expected = { kind: 'unreadable', location: join(root, 'docs', 'a-directory.md') };
      // ACT
      const actual = readTextIn(root, 'docs/a-directory.md');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('the gate reader', () => {
    it('keeps its first answer after the file changes on disk', () => {
      // ARRANGE
      const planted = join(root, 'docs', 'memoised.md');
      const expected = { kind: 'text', text: 'first\n' };
      const rewritten = 'second\n';
      // ACT
      const before = readTextIn(root, 'docs/memoised.md');
      writeFileSync(planted, rewritten);
      const after = readTextIn(root, 'docs/memoised.md');
      // ASSERT
      expect(before).toEqual(expected);
      expect(after).toEqual(expected);
    });

    it('keeps its first answer after an absent file is created', () => {
      // ARRANGE
      const planted = join(root, 'docs', 'appears-later.md');
      const expected = { kind: 'absent', location: planted };
      const written = 'now it exists\n';
      // ACT
      const before = readTextIn(root, 'docs/appears-later.md');
      writeFileSync(planted, written);
      const after = readTextIn(root, 'docs/appears-later.md');
      // ASSERT
      expect(before).toEqual(expected);
      expect(after).toEqual(expected);
    });

    it('answers unreadable for a symlink chain that closes on itself', () => {
      // ARRANGE
      const first = join(root, 'docs', 'loop-a.md');
      const second = join(root, 'docs', 'loop-b.md');
      const expected = { kind: 'unreadable', location: first };
      // ACT
      symlinkSync(second, first);
      symlinkSync(first, second);
      const actual = readTextIn(root, 'docs/loop-a.md');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps one answer for host-path spellings that normalise to the same file', () => {
      // ARRANGE
      const planted = join(root, 'docs', 'one-answer.md');
      const equivalent = `${root}/docs/./one-answer.md`;
      const expected = { kind: 'text', text: 'first answer\n' };
      writeFileSync(planted, expected.text);
      // ACT
      const before = readTextAt(planted);
      writeFileSync(planted, 'second answer\n');
      const after = readTextAt(equivalent);
      // ASSERT
      expect(before).toEqual(expected);
      expect(after).toEqual(expected);
    });
  });
});
