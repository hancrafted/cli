import { describe, expect, it } from 'vitest';

import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { rulesIn } from './oxlint-rules.pure.ts';

describe('success cases', () => {
  describe('rulesIn', () => {
    it('lists the clean-code rules the file turns on', () => {
      // ARRANGE
      const text = '{"rules":{"complexity":"error","max-depth":"warn","no-console":"error"}}';
      // ACT
      const rules = rulesIn(text);
      // ASSERT
      expect(rules).toEqual(['complexity', 'max-depth']);
    });

    it('lists none for an object that sets no rules', () => {
      // ARRANGE
      const text = '{}';
      // ACT
      const rules = rulesIn(text);
      // ASSERT
      expect(rules).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('rulesIn', () => {
    it.each(['null', '[]', '"mine"', '5', '{', ''])('reads %j as telling nothing, so every rule', (text) => {
      // ARRANGE
      // ACT
      const rules = rulesIn(text);
      // ASSERT
      expect(rules).toEqual(ALL_CLEAN_CODE_RULES);
    });

    it.each(['{"rules":null}', '{"rules":[]}', '{"rules":"off"}'])(
      'reads %j as telling nothing, so every rule',
      (text) => {
        // ARRANGE
        // ACT
        const rules = rulesIn(text);
        // ASSERT
        expect(rules).toEqual(ALL_CLEAN_CODE_RULES);
      },
    );
  });
});

describe('edge cases', () => {
  describe('rulesIn', () => {
    it('reads a missing file as every rule', () => {
      // ARRANGE
      // ACT
      const rules = rulesIn(undefined);
      // ASSERT
      expect(rules).toEqual(ALL_CLEAN_CODE_RULES);
    });
  });
});
