import { describe, expect, it } from 'vitest';

import type { FrontmatterRule } from '../../section.ts';
import { unknownKeyViolations } from './unknown-key.pure';

const REFERENCE = { ruleId: 'reference', intent: 'Reference pages are looked up by slug' };

describe('success cases', () => {
  describe('unknown keys', () => {
    it('reports nothing when the rule leaves unknownFields at its default', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        fields: { type: { presence: 'required' } },
      };
      const data = { type: 'reference', anything: 'else' };
      const clean: readonly unknown[] = [];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toEqual(clean);
    });

    it('reports nothing when unknownFields is written as allowed', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ...REFERENCE, folders: ['docs/'], unknownFields: 'allowed', fields: {} };
      const data = { whatever: 1 };
      const clean: readonly unknown[] = [];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toEqual(clean);
    });

    it('reports nothing when every key in the file is one the rule names', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        fields: { type: { presence: 'required' }, slug: { presence: 'optional' } },
      };
      const data = { type: 'reference', slug: 'triage-labels' };
      const clean: readonly unknown[] = [];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toEqual(clean);
    });
  });
});

describe('failure cases', () => {
  describe('unknown keys', () => {
    it('reports a key the rule does not name, with the permitted set derived', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/reference/'],
        unknownFields: 'forbidden',
        fields: { type: { presence: 'required' }, description: { presence: 'required' } },
      };
      const data = { type: 'reference', description: 'A page.', reviewedBy: 'nobody' };
      const expected = [
        {
          field: 'reviewedBy',
          value: 'nobody',
          violation: 'FRONTMATTER__UNKNOWN_KEY_FORBIDDEN',
          requirement: { unknownFields: 'forbidden', allowedKeys: ['type', 'description'] },
        },
      ];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toStrictEqual(expected);
    });

    it('reports several unknown keys in the frontmatter own key order', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        fields: { type: { presence: 'required' } },
      };
      const data = { zebra: 1, type: 'reference', apple: 2 };
      const expected = ['zebra', 'apple'];
      // ACT
      const actual = unknownKeyViolations(rule, data).map((found) => found.field);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('unknown keys', () => {
    it('permits the top-level key a nested address reaches through', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        fields: { 'generated.by': { presence: 'required' }, 'sources[].id': { presence: 'required' } },
      };
      const data = { generated: { by: 'claude-opus/5' }, sources: [{ id: 'spec' }] };
      const clean: readonly unknown[] = [];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toEqual(clean);
    });

    it('dedupes the permitted set, keeping the config order', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        fields: {
          sources: { minItems: 1 },
          'sources[].id': { presence: 'required' },
          'sources[].resource': { presence: 'required' },
          type: { presence: 'required' },
        },
      };
      const data = { unexpected: true };
      const expected = ['sources', 'type'];
      // ACT
      const actual = unknownKeyViolations(rule, data)[0].requirement.allowedKeys;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('permits a key a cross-field set names but no field constraint does', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        allOf: ['title', 'description'],
        fields: { type: { presence: 'required' } },
      };
      const data = { type: 'workflow', title: 'A title', description: 'A description' };
      const clean: readonly unknown[] = [];
      // ACT
      const actual = unknownKeyViolations(rule, data);
      // ASSERT
      expect(actual).toEqual(clean);
    });

    it('reports a container evidence value by its keys, never their contents', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ...REFERENCE,
        folders: ['docs/'],
        unknownFields: 'forbidden',
        fields: { type: { presence: 'required' } },
      };
      const data = { type: 'reference', extra: { secret: 'do not print me' } };
      const expected = { keys: ['secret'] };
      // ACT
      const actual = unknownKeyViolations(rule, data)[0].value;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
