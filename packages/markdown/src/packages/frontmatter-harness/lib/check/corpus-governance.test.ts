// Colocated unit test for pairing corpus paths with the rules that won them.
//
// This runs BEFORE any file is opened, which is what lets `check` read only
// the files it is going to report on. An invisible file is absent from the
// result for the stronger reason that nothing ever read it.

import { describe, expect, it } from 'vitest';
import type { FrontmatterRule } from '../../section.ts';
import { governedFiles } from './corpus-governance.pure';

const INDEX: FrontmatterRule = {
  ruleId: 'index-files',
  intent: 'An index carries no frontmatter',
  fileNames: ['index.md'],
};
const PLAIN: FrontmatterRule = { ruleId: 'plain', intent: 'Say what you are', folders: ['docs/plain/'] };

describe('success cases', () => {
  describe('corpus governance', () => {
    it('pairs each path with the rule that won it', () => {
      // ARRANGE
      const files = ['docs/plain/notes.md'];
      const expected = ['plain'];
      // ACT
      const actual = governedFiles(files, [INDEX, PLAIN]).map((file) => file.rule.ruleId);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps the walker order it was given', () => {
      // `files` is reported in walker order, so the pairing must not sort.
      // ARRANGE
      const files = ['docs/plain/zebra.md', 'docs/plain/apple.md'];
      const expected = ['docs/plain/zebra.md', 'docs/plain/apple.md'];
      // ACT
      const actual = governedFiles(files, [PLAIN]).map((file) => file.path);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('corpus governance', () => {
    it('drops a path no rule selects', () => {
      // ARRANGE
      const files = ['README.md', 'docs/plain/notes.md'];
      const expected = ['docs/plain/notes.md'];
      // ACT
      const actual = governedFiles(files, [PLAIN]).map((file) => file.path);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('governs nothing when the rule list is empty', () => {
      // ARRANGE
      const files = ['docs/plain/notes.md'];
      const empty: readonly unknown[] = [];
      // ACT
      const actual = governedFiles(files, []);
      // ASSERT
      expect(actual).toEqual(empty);
    });
  });
});

describe('edge cases', () => {
  describe('corpus governance', () => {
    it('gives a file to the first rule that selects it, not the most specific', () => {
      // Written order IS the precedence, and `index.md` sits above the directory
      // rule that also selects this path.
      // ARRANGE
      const files = ['docs/plain/index.md'];
      const expected = ['index-files'];
      // ACT
      const actual = governedFiles(files, [INDEX, PLAIN]).map((file) => file.rule.ruleId);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('governs nothing for an empty corpus', () => {
      // ARRANGE
      const empty: readonly unknown[] = [];
      // ACT
      const actual = governedFiles([], [PLAIN]);
      // ASSERT
      expect(actual).toEqual(empty);
    });
  });
});
