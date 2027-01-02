import { describe, expect, it } from 'vitest';

import { changeKind, globMatcher, touches } from './change-kind.pure.ts';

describe('success cases', () => {
  describe('globMatcher', () => {
    it('matches ** across folders and * within one segment', () => {
      // ARRANGE
      // ACT
      const actual = globMatcher('src/**').test('src/a/b.ts');
      // ASSERT
      expect(actual).toBe(true);
      expect(globMatcher('src/*.ts').test('src/a/b.ts')).toBe(false);
      expect(globMatcher('**/*.md').test('a.md')).toBe(true);
    });

    it('escapes regular expression characters of the glob', () => {
      // ARRANGE
      // ACT
      const actual = globMatcher('a.b').test('axb');
      // ASSERT
      expect(actual).toBe(false);
    });
  });

  describe('touches', () => {
    it('is true when any path matches any glob', () => {
      // ARRANGE
      // ACT
      const actual = touches(['docs/a.md', 'package.json'], ['src/**', 'package.json']);
      // ASSERT
      expect(actual).toBe(true);
      expect(touches(['docs/a.md'], ['src/**'])).toBe(false);
      expect(touches(['src/a.ts'], [])).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('changeKind', () => {
    it('is docs-only when every path matches a docs glob, at any depth', () => {
      // ARRANGE
      const documentFiles = ['**/*.md'];
      // ACT
      const actual = changeKind(
        ['README.md', 'docs/agents/issue-tracker.md', '.archgate/adrs/HADR-001.md'],
        documentFiles,
      ).docsOnly;
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('changeKind', () => {
    it('is not docs-only when one path is not Markdown', () => {
      // ARRANGE
      // ACT
      const actual = changeKind(['README.md', 'src/index.ts'], ['**/*.md']).docsOnly;
      // ASSERT
      expect(actual).toBe(false);
    });

    it('is not docs-only for an empty change set', () => {
      // ARRANGE
      // ACT
      const actual = changeKind([], ['**/*.md']).docsOnly;
      // ASSERT
      expect(actual).toBe(false);
    });

    it('is not docs-only for Markdown outside the docs globs, which a test may read', () => {
      // ARRANGE
      const documentFiles = ['*.md', 'docs/**/*.md'];
      // ACT
      const actual = changeKind(['README.md', 'packages/adr/packs/adrs/HCODE-003-comments.md'], documentFiles).docsOnly;
      // ASSERT
      expect(actual).toBe(false);
    });

    it('is never docs-only when no docs glob is configured', () => {
      // ARRANGE
      // ACT
      const actual = changeKind(['README.md'], []).docsOnly;
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
