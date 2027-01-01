import { describe, expect, it } from 'vitest';

import type { AssessConditions, FrontmatterRule } from '../../section.ts';
import { effectivePrompt } from './assess-prompt.pure';

const MODULE_SENTENCE = 'This file is past its freshness date. Tell the user and offer to re-verify it.';
const RULE_SENTENCE = 'Re-verify by web research before quoting this.';

const moduleBlock: AssessConditions = { stale: MODULE_SENTENCE };

const bare: FrontmatterRule = { ruleId: 'research', intent: 'Research is indexed', folders: ['docs/research/'] };

const speaking: FrontmatterRule = { ...bare, assess: { stale: RULE_SENTENCE } };

describe('success cases', () => {
  describe('effectivePrompt', () => {
    it("takes the rule's own sentence, and names the rule as its source", () => {
      // ARRANGE
      const expected = { prompt: RULE_SENTENCE, source: 'rule' };
      // ACT
      const actual = effectivePrompt(speaking, moduleBlock);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('falls back to the Module-wide sentence, and names that scope as its source', () => {
      // ARRANGE
      const expected = { prompt: MODULE_SENTENCE, source: 'module-wide' };
      // ACT
      const actual = effectivePrompt(bare, moduleBlock);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('effectivePrompt', () => {
    it('answers with nothing when no block was written at all', () => {
      // ARRANGE
      const noModuleBlock = undefined;
      // ACT
      const actual = effectivePrompt(bare, noModuleBlock);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('answers with nothing when the sentence was written empty', () => {
      // ARRANGE
      const emptied: AssessConditions = { stale: '' };
      // ACT
      const actual = effectivePrompt(bare, emptied);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('effectivePrompt', () => {
    it('replaces the Module block whole, so an empty rule block declines the default', () => {
      // ARRANGE
      const declining = { ...bare, assess: {} } as FrontmatterRule;
      // ACT
      const actual = effectivePrompt(declining, moduleBlock);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});
