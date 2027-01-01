import { describe, expect, it } from 'vitest';

import { frontmatterBlock } from './frontmatter-block.pure';

describe('success cases', () => {
  describe('frontmatter block extraction', () => {
    it('returns the bytes between the fences', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntitle: A file\n---\n\n# Body\n';
      const expected = { kind: 'present', text: 'type: plain\ntitle: A file', body: '\n# Body\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('stops at the first closing fence, leaving later ones to the body', () => {
      // ARRANGE
      const file = '---\ntype: plain\n---\n\nProse\n\n---\n\nMore prose\n';
      const expected = { kind: 'present', text: 'type: plain', body: '\nProse\n\n---\n\nMore prose\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('frontmatter block extraction', () => {
    it('reports a file with no fence at all as absent', () => {
      // ARRANGE
      const file = '# Notes that never opened a block\n\nProse only.\n';
      const expected = { kind: 'absent', body: file };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an opening fence that is never closed as unterminated', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntitle: The fence that never closes\n\nProse\n';
      const expected = { kind: 'unterminated' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('does not read a fence that opens anywhere but the first line', () => {
      // ARRANGE
      const file = '# A heading first\n\n---\ntype: plain\n---\n';
      const expected = { kind: 'absent', body: file };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('frontmatter block extraction', () => {
    it('returns empty bytes for an immediately closed fence', () => {
      // ARRANGE
      const file = '---\n---\n\n# Plain documents\n';
      const expected = { kind: 'present', text: '', body: '\n# Plain documents\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a block whose lines end in carriage returns', () => {
      // ARRANGE
      const file = '---\r\ntype: plain\r\n---\r\n\r\n# Body\r\n';
      const expected = { kind: 'present', text: 'type: plain', body: '\r\n# Body\r\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a block behind a byte-order mark', () => {
      // ARRANGE
      const file = '﻿---\ntype: plain\n---\n';
      const expected = { kind: 'present', text: 'type: plain', body: '' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads an entirely empty file as absent', () => {
      // ARRANGE
      const file = '';
      const expected = { kind: 'absent', body: '' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
    it('hands back the body without the byte-order mark when no block opens', () => {
      // ARRANGE
      const file = '\ufeff# Title\n';
      const expected = { kind: 'absent', body: '# Title\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps a comment line inside the block out of the body', () => {
      // ARRANGE
      const file = '---\n# a comment\ntype: plain\n---\n# Title\n';
      const expected = { kind: 'present', text: '# a comment\ntype: plain', body: '# Title\n' };
      // ACT
      const actual = frontmatterBlock(file);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
