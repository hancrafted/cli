import { describe, expect, it } from 'vitest';

import { parseDocument } from './parse-document.pure';

describe('success cases', () => {
  describe('document parse', () => {
    it('parses a block into a mapping', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntitle: A file\n---\n\n# Body\n';
      const expected = { kind: 'mapping', data: { type: 'plain', title: 'A file' } };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps a nested mapping and a list intact', () => {
      // ARRANGE
      const file = '---\ngenerated:\n  by: claude-opus/5\nsources:\n  - id: spec\n---\n';
      const expected = { kind: 'mapping', data: { generated: { by: 'claude-opus/5' }, sources: [{ id: 'spec' }] } };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a file with no fence as absent', () => {
      // ARRANGE
      const file = '# Notes\n\nProse only.\n';
      const expected = { kind: 'absent' };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('document parse', () => {
    it('reports bytes that are not valid YAML as unparseable', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntags: [okf, provenance\n---\n';
      const expected = { kind: 'unparseable' };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a block that parses to a list as unparseable', () => {
      // ARRANGE
      const file = '---\n- type: plain\n- title: A block that is a list\n---\n';
      const expected = { kind: 'unparseable' };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a block that parses to a bare scalar as unparseable', () => {
      // ARRANGE
      const file = '---\njust a sentence\n---\n';
      const expected = { kind: 'unparseable' };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a fence that never closes as unterminated, and leaves no body', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntitle: The fence that never closes\n\n# Looks like a title\n';
      const expected = { frontmatter: { kind: 'unterminated' }, body: '' };
      // ACT
      const actual = parseDocument(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('document parse', () => {
    it('reads an immediately closed fence as an empty mapping', () => {
      // ARRANGE
      const file = '---\n---\n\n# Plain documents\n';
      const expected = { kind: 'mapping', data: {} };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a comment-only block as an empty mapping', () => {
      // ARRANGE
      const file = '---\n# nothing but a comment\n---\n';
      const expected = { kind: 'mapping', data: {} };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps a written-and-blank key as a null value rather than dropping it', () => {
      // ARRANGE
      const file = '---\ntype:\n---\n';
      const expected = { kind: 'mapping', data: { type: null } };
      // ACT
      const actual = parseDocument(file).frontmatter;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps the body after the closing fence, line endings intact', () => {
      // ARRANGE
      const file = '---\ntype: research\n---\n# Report\n';
      const expected = '# Report\n';
      // ACT
      const actual = parseDocument(file).body;
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('keeps the body of an unparseable block', () => {
      // ARRANGE
      const file = '---\ntype: [research\n---\n# Research\n';
      const expected = { frontmatter: { kind: 'unparseable' }, body: '# Research\n' };
      // ACT
      const actual = parseDocument(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a file with no block as all body, byte order mark dropped', () => {
      // ARRANGE
      const file = '\uFEFF# Report\n';
      const expected = { frontmatter: { kind: 'absent' }, body: '# Report\n' };
      // ACT
      const actual = parseDocument(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a block behind a byte order mark', () => {
      // ARRANGE
      const file = '\uFEFF---\ntype: research\n---\n# Report\n';
      const expected = { frontmatter: { kind: 'mapping', data: { type: 'research' } }, body: '# Report\n' };
      // ACT
      const actual = parseDocument(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
