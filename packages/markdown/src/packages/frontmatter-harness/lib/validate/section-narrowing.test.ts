import { describe, expect, it } from 'vitest';

import { isFrontmatterConfig } from './section-narrowing.pure';

const rule = { ruleId: 'research', intent: 'Research notes cite what they drew on', folders: ['docs/'] };

describe('success cases', () => {
  describe('isFrontmatterConfig', () => {
    it('accepts a section the validator finds no fault in', () => {
      // ARRANGE
      const section = { rules: [rule] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('accepts both payload variants, so the union is earned rather than assumed', () => {
      // ARRANGE
      const section = {
        rules: [
          rule,
          { ruleId: 'plain', intent: 'Plain docs carry none', folders: ['docs/plain/'], frontmatter: 'forbidden' },
        ],
      };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('isFrontmatterConfig', () => {
    it('rejects a section that is not a mapping', () => {
      // ARRANGE
      const section = 'rules';
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects a rule list that is not a list', () => {
      // ARRANGE
      const section = { rules: { research: rule } };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects a rule missing a key the contract makes mandatory', () => {
      // ARRANGE
      const section = { rules: [{ ruleId: 'research', folders: ['docs/'] }] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects a rule carrying neither selector axis, the one illegal state the type leaves open', () => {
      // ARRANGE
      const section = { rules: [{ ruleId: rule.ruleId, intent: rule.intent }] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('isFrontmatterConfig', () => {
    it('rejects an absent section, which names no module at all', () => {
      // ARRANGE
      const section = undefined;
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects an empty rule list, which is a config error and not an inert harness', () => {
      // ARRANGE
      const section = { rules: [] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('rejects a list-valued key holding a non-string, the shape this narrowing was opened for', () => {
      // ARRANGE
      const section = { rules: [{ ...rule, folders: ['docs/', 3] }] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('reaches the deepest tier, so a bad constraint cannot ride in under a good rule', () => {
      // ARRANGE
      const section = { rules: [{ ...rule, fields: { slug: { presence: 'maybe' } } }] };
      // ACT
      const actual = isFrontmatterConfig(section);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
