import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { listMarkdownFiles } from '../list-markdown-files.ts';

let root = '';
let plainFile = '';

let escaping = '';

let looping = '';

let outside = '';

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'foundation-walk-'));

  mkdirSync(join(root, 'docs', 'nested'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'pkg'), { recursive: true });
  mkdirSync(join(root, '.git'), { recursive: true });
  mkdirSync(join(root, '.claude'), { recursive: true });
  mkdirSync(join(root, 'empty'), { recursive: true });

  writeFileSync(join(root, 'README.md'), '');
  writeFileSync(join(root, 'notes.txt'), '');
  writeFileSync(join(root, '.hidden.md'), '');
  writeFileSync(join(root, 'docs', 'a.md'), '');
  writeFileSync(join(root, 'docs', 'b.md'), '');
  writeFileSync(join(root, 'docs', 'nested', 'c.md'), '');
  writeFileSync(join(root, 'node_modules', 'pkg', 'readme.md'), '');
  writeFileSync(join(root, '.git', 'x.md'), '');
  writeFileSync(join(root, '.claude', 'y.md'), '');

  symlinkSync(join(root, 'docs'), join(root, 'linked-docs'));
  symlinkSync(join(root, 'docs', 'a.md'), join(root, 'LINK.md'));

  plainFile = join(root, 'README.md');

  outside = mkdtempSync(join(tmpdir(), 'foundation-walk-outside-'));
  writeFileSync(join(outside, 'elsewhere.md'), '');

  escaping = mkdtempSync(join(tmpdir(), 'foundation-walk-escaping-'));
  mkdirSync(join(escaping, 'docs'), { recursive: true });
  writeFileSync(join(escaping, 'docs', 'own.md'), '');
  symlinkSync(join(outside, 'elsewhere.md'), join(escaping, 'docs', 'ESCAPE.md'));

  looping = mkdtempSync(join(tmpdir(), 'foundation-walk-looping-'));
  mkdirSync(join(looping, 'docs'), { recursive: true });
  writeFileSync(join(looping, 'docs', 'real.md'), '');
  symlinkSync(join(looping, 'docs'), join(looping, 'docs', 'cycle'));
  symlinkSync(join(looping, 'docs', 'knot-b.md'), join(looping, 'docs', 'knot-a.md'));
  symlinkSync(join(looping, 'docs', 'knot-a.md'), join(looping, 'docs', 'knot-b.md'));
});

afterAll(() => {
  for (const planted of [root, escaping, looping, outside]) {
    rmSync(planted, { recursive: true, force: true });
  }
});

describe('success cases', () => {
  describe('listMarkdownFiles', () => {
    it('returns every corpus member, root-relative and lexicographically sorted', () => {
      // ARRANGE
      const corpus = ['LINK.md', 'README.md', 'docs/a.md', 'docs/b.md', 'docs/nested/c.md'];
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).toEqual(corpus);
    });

    it('collects a symlinked document rather than dropping it', () => {
      // ARRANGE
      const linked = 'LINK.md';
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).toContain(linked);
    });

    it('answers an empty array for a root that holds no markdown', () => {
      // ARRANGE
      const empty = join(root, 'empty');
      // ACT
      const actual = listMarkdownFiles(empty);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('listMarkdownFiles', () => {
    it('refuses a root that does not exist, rather than answering empty', () => {
      // ARRANGE
      const missing = join(root, 'no-such-directory');
      // ACT
      const actual = listMarkdownFiles(missing);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('refuses the whole tree when a symlink reaches outside the corpus root', () => {
      // ARRANGE
      const refused = undefined;
      // ACT
      const actual = listMarkdownFiles(escaping);
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses a root that is a file rather than a directory', () => {
      // ARRANGE
      const notADirectory = plainFile;
      // ACT
      const actual = listMarkdownFiles(notADirectory);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('listMarkdownFiles', () => {
    it('refuses node_modules at any depth, which is the refusal no glob makes', () => {
      // ARRANGE
      const buried = 'node_modules/pkg/readme.md';
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).not.toContain(buried);
    });

    it('refuses .git and every other dot-directory', () => {
      // ARRANGE
      const inGit = '.git/x.md';
      const inDotDirectory = '.claude/y.md';
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).not.toContain(inGit);
      expect(actual).not.toContain(inDotDirectory);
    });

    it('does not follow a symlinked directory, so its files are not counted twice', () => {
      // ARRANGE
      const throughLink = 'linked-docs/a.md';
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).not.toContain(throughLink);
    });

    it('reports a tree holding a directory cycle rather than crashing on it', () => {
      // ARRANGE
      const corpus = ['docs/real.md'];
      // ACT
      const actual = listMarkdownFiles(looping);
      // ASSERT
      expect(actual).toEqual(corpus);
    });

    it('reports a tree holding a symlink chain that closes on itself', () => {
      // ARRANGE
      const firstKnot = 'docs/knot-a.md';
      const secondKnot = 'docs/knot-b.md';
      // ACT
      const actual = listMarkdownFiles(looping);
      // ASSERT
      expect(actual).not.toContain(firstKnot);
      expect(actual).not.toContain(secondKnot);
    });

    it('leaves a non-markdown file and a dotfile out of the corpus', () => {
      // ARRANGE
      const notMarkdown = 'notes.txt';
      const dotfile = '.hidden.md';
      // ACT
      const actual = listMarkdownFiles(root);
      // ASSERT
      expect(actual).not.toContain(notMarkdown);
      expect(actual).not.toContain(dotfile);
    });
  });
});
