import { describe, expect, it } from 'vitest';

import { assessBlockFaults, hasStalePrompt, unfireableAssessFaults } from './assess-faults.pure';

const AT = 'frontmatter.rules[0]';
const BLOCK_AT = 'frontmatter.assess';
const SENTENCE = 'Re-verify this against the source before quoting it.';

const moduleBlock = { stale: SENTENCE };

const requiring = {
  ruleId: 'freshness',
  intent: 'A page that goes out of date says when to stop trusting it',
  folders: ['docs/'],
  fields: { stale_after: { presence: 'required' } },
};

const silent = { ruleId: 'notes', intent: 'Notes say what they are', folders: ['docs/'] };

describe('success cases', () => {
  describe('assessBlockFaults', () => {
    it('accepts a block naming the one condition', () => {
      // ARRANGE
      const block = moduleBlock;
      // ACT
      const actual = assessBlockFaults(block, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts an absent block, because the key is optional at both tiers', () => {
      // ARRANGE
      const unwritten = undefined;
      // ACT
      const actual = assessBlockFaults(unwritten, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('unfireableAssessFaults', () => {
    it('accepts a rule that requires the field its own prompt is answered from', () => {
      // ARRANGE
      const rule = { ...requiring, assess: { stale: SENTENCE } };
      const noModuleBlock = undefined;
      // ACT
      const actual = unfireableAssessFaults(rule, AT, noModuleBlock);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a rule that requires the field when the MODULE carries the prompt', () => {
      // ARRANGE
      const rule = requiring;
      // ACT
      const actual = unfireableAssessFaults(rule, AT, moduleBlock);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('assessBlockFaults', () => {
    it('reports a condition the vocabulary does not define, at the key as written', () => {
      // ARRANGE
      const block = { stale: SENTENCE, unverified: 'Nobody has signed this off.' };
      const expected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: `${BLOCK_AT}.unverified` }];
      // ACT
      const actual = assessBlockFaults(block, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports `assess:` written with nothing after it, which YAML parses as null', () => {
      // ARRANGE
      const written = null;
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: BLOCK_AT }];
      // ACT
      const actual = assessBlockFaults(written, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a prompt that is present and unusable, once rather than twice', () => {
      // ARRANGE
      const block = { stale: '' };
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: `${BLOCK_AT}.stale` }];
      // ACT
      const actual = assessBlockFaults(block, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('unfireableAssessFaults', () => {
    it('reports a Module-wide prompt reaching a rule that could never fire it', () => {
      // ARRANGE
      const rule = silent;
      const expected = [{ code: 'CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', location: AT }];
      // ACT
      const actual = unfireableAssessFaults(rule, AT, moduleBlock);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it("reports a rule's own prompt that could never fire", () => {
      // ARRANGE
      const rule = { ...silent, assess: { stale: SENTENCE } };
      const noModuleBlock = undefined;
      const expected = [{ code: 'CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', location: AT }];
      // ACT
      const actual = unfireableAssessFaults(rule, AT, noModuleBlock);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('assessBlockFaults', () => {
    it('leaves an explicitly empty block legal and silent', () => {
      // ARRANGE
      const declining = {};
      // ACT
      const actual = assessBlockFaults(declining, BLOCK_AT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('does not treat a non-string prompt as a prompt', () => {
      // ARRANGE
      const block = { stale: ['a sentence in a list'] };
      const expected = false;
      // ACT
      const actual = hasStalePrompt(block);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });

  describe('unfireableAssessFaults', () => {
    it('does not accept `presence: optional`, which is the accidental case', () => {
      // ARRANGE
      const rule = { ...silent, fields: { stale_after: { presence: 'optional' } } };
      const expected = [{ code: 'CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', location: AT }];
      // ACT
      const actual = unfireableAssessFaults(rule, AT, moduleBlock);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('exempts a frontmatter-forbidden rule, which has no field to require', () => {
      // ARRANGE
      const rule = {
        ruleId: 'index-files',
        intent: 'An index carries no frontmatter',
        fileNames: ['index.md'],
        frontmatter: 'forbidden',
      };
      // ACT
      const actual = unfireableAssessFaults(rule, AT, moduleBlock);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('lets an empty rule block decline a Module default that would otherwise be unfireable', () => {
      // ARRANGE
      const rule = { ...silent, assess: {} };
      // ACT
      const actual = unfireableAssessFaults(rule, AT, moduleBlock);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
