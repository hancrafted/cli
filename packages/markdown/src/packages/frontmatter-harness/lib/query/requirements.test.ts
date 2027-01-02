import { describe, expect, it } from 'vitest';

import type { FrontmatterRule } from '../../section.ts';
import { requirementsForRule } from './requirements.pure';

const UNKNOWN_KEYS = 'unknownFields';
const CROSS_FIELD = 'crossField';
const FRONTMATTER = 'frontmatter';
const FIELDS = 'fields';

describe('success cases', () => {
  describe('requirementsForRule', () => {
    it('answers a frontmatter-forbidden rule with nothing else to ask', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ruleId: 'plain',
        intent: 'Plain docs carry no frontmatter',
        folders: ['docs/plain/'],
        frontmatter: 'forbidden',
      };
      const expected = { frontmatter: 'forbidden' };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('sorts fields by address rather than by written order', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ruleId: 'reference',
        intent: 'Reference pages say how far they can be trusted',
        folders: ['docs/reference/'],
        fields: {
          type: { presence: 'required' },
          draft: { presence: 'forbidden' },
          slug: { pattern: '^[a-z]+$', intent: 'Slugs are lowercase' },
        },
      };
      const expected = ['draft', 'slug', 'type'];
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(FIELDS in actual && actual.fields.map((entry) => entry.field)).toEqual(expected);
    });

    it('carries every constraint flat beside the address, intent verbatim', () => {
      // ARRANGE
      const verbatim = 'Slugs are lowercase words joined by single hyphens';
      const rule: FrontmatterRule = {
        ruleId: 'reference',
        intent: 'rule level',
        folders: ['docs/'],
        fields: { slug: { pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', intent: verbatim } },
      };
      const expected = [{ field: 'slug', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', intent: verbatim }];
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(FIELDS in actual && actual.fields).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('requirementsForRule', () => {
    it('leaves an unwritten unknownFields absent rather than spelling it allowed', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'], fields: {} };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(actual).not.toHaveProperty(UNKNOWN_KEYS);
    });

    it('gives a forbidden rule no fields key at all', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'], frontmatter: 'forbidden' };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(actual).not.toHaveProperty(FIELDS);
    });

    it('omits crossField when the rule states no set constraint', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'] };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(actual).not.toHaveProperty(CROSS_FIELD);
    });
  });
});

describe('edge cases', () => {
  describe('requirementsForRule', () => {
    it('always presents fields, empty when the rule names none', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'] };
      const expected: unknown[] = [];
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(FIELDS in actual && actual.fields).toEqual(expected);
      expect(actual).not.toHaveProperty(FRONTMATTER);
    });

    it('carries only the set constraints the Operator wrote', () => {
      // ARRANGE
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'], anyOf: ['a', 'b'] };
      const expected = { anyOf: ['a', 'b'] };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(CROSS_FIELD in actual && actual.crossField).toEqual(expected);
    });

    it('keeps an explicitly written unknownFields', () => {
      // ARRANGE
      const written = 'forbidden';
      const rule: FrontmatterRule = { ruleId: 'r', intent: 'i', folders: ['docs/'], unknownFields: 'forbidden' };
      // ACT
      const actual = requirementsForRule(rule);
      // ASSERT
      expect(UNKNOWN_KEYS in actual && actual.unknownFields).toBe(written);
    });
  });
});
