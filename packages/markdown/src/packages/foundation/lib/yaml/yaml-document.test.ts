import { describe, expect, it } from 'vitest';

import { parseYamlDocument } from './yaml-document.pure';

describe('success cases', () => {
  describe('parseYamlDocument', () => {
    it('returns the mapping a document parses to', () => {
      // ARRANGE
      const text = 'frontmatter:\n rules: []\n';
      const expected = { kind: 'mapping', document: { frontmatter: { rules: [] } } };
      // ACT
      const actual = parseYamlDocument(text);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('parseYamlDocument', () => {
    it('reports a fault, not the parser message, when the bytes do not parse', () => {
      // ARRANGE
      const text = 'frontmatter:\n rules: [\n unclosed';
      const expected = { kind: 'fault' };
      // ACT
      const actual = parseYamlDocument(text);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a fault when valid YAML parses to something other than a mapping', () => {
      // ARRANGE
      const text = '- one\n- two\n';
      const expected = { kind: 'fault' };
      // ACT
      const actual = parseYamlDocument(text);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('parseYamlDocument', () => {
    it('reports an empty mapping for an empty document', () => {
      // ARRANGE
      const text = '';
      const expected = { kind: 'mapping', document: {} };
      // ACT
      const actual = parseYamlDocument(text);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an empty mapping for a comment-only document', () => {
      // ARRANGE
      const text = '# nothing here\n';
      const expected = { kind: 'mapping', document: {} };
      // ACT
      const actual = parseYamlDocument(text);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
