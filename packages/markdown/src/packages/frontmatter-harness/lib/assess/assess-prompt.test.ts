import { describe, expect, it } from 'vitest';

import type { FrontmatterRule } from '../../section.ts';
import { effectivePrompt } from './assess-prompt.pure';

const MODULE_SENTENCE = 'This file is past its freshness date. Tell the user and offer to re-verify it.';
const RULE_SENTENCE = 'Re-verify by web research before quoting this.';

const bare: FrontmatterRule = { ruleId: 'research', intent: 'Research is indexed', folders: ['docs/research/'] };

const speaking: FrontmatterRule = { ...bare, staleInstruction: RULE_SENTENCE };

describe('success cases', () => {
  describe('effectivePrompt', () => {
    it("takes the rule's own sentence, and names the rule as its source", () => {
      // ARRANGE
      const expected = { prompt: RULE_SENTENCE, source: 'rule' };
      // ACT
      const actual = effectivePrompt(speaking, MODULE_SENTENCE);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('falls back to the Module-wide sentence, and names that scope as its source', () => {
      // ARRANGE
      const expected = { prompt: MODULE_SENTENCE, source: 'module-wide' };
      // ACT
      const actual = effectivePrompt(bare, MODULE_SENTENCE);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('effectivePrompt', () => {
    it('answers with nothing when no sentence was written at all', () => {
      // ARRANGE
      const noModuleSentence = undefined;
      // ACT
      const actual = effectivePrompt(bare, noModuleSentence);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('answers with nothing when the sentence was written empty', () => {
      // ARRANGE
      const emptied = '';
      // ACT
      const actual = effectivePrompt(bare, emptied);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('effectivePrompt', () => {
    it('lets an empty sentence of the rule decline the Module-wide one', () => {
      // ARRANGE
      const declining = { ...bare, staleInstruction: '' };
      // ACT
      const actual = effectivePrompt(declining, MODULE_SENTENCE);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});
