import { describe, expect, it } from 'vitest';

import { isBodyStructureConfig, sectionFaults } from './section-faults.pure.ts';

const SOUND = {
  ruleId: 'sound',
  folders: ['docs/'],
  intent: 'A sound rule, so the only fault reported is the one below.',
  headings: [{ purpose: 'heading', level: 1 }],
};

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });

describe('success cases', () => {
  describe('sectionFaults', () => {
    it('finds nothing in a sound section, and narrows it to the section type', () => {
      // ARRANGE
      const section = { rules: [SOUND, { ...SOUND, ruleId: 'other', headings: [{ purpose: 'heading', level: 1 }] }] };
      const expected = { faults: [], narrowed: true };
      // ACT
      const actual = { faults: sectionFaults(section), narrowed: isBodyStructureConfig(section) };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('accepts a closed Rule with no headings, a closed Rule with headings, and allow beside a maxLevel', () => {
      // ARRANGE
      const base = { ruleId: SOUND.ruleId, folders: SOUND.folders, intent: SOUND.intent };
      const rules = [
        { ...base, ruleId: 'a', unknownHeadings: 'forbidden' },
        { ...base, ruleId: 'b', unknownHeadings: 'forbidden', headings: SOUND.headings },
        { ...base, ruleId: 'c', unknownHeadings: 'allowed', maxLevel: 3 },
        { ...base, ruleId: 'd', unknownHeadings: 'allowed', headings: SOUND.headings },
      ];
      const expected: readonly unknown[] = [];
      // ACT
      const actual = sectionFaults({ rules });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('sectionFaults', () => {
    it('refuses an unrecognised section key and an empty rule list', () => {
      // ARRANGE
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'not-a-section-key']),
        fault('CONFIG_EMPTY_RULE_LIST', ['bodyStructure', 'rules']),
      ];
      // ACT
      const actual = sectionFaults({ 'not-a-section-key': true, rules: [] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a duplicate id at the later Rule, before any Rule is walked', () => {
      // ARRANGE
      const unexplained = { ruleId: 'sound', folders: ['docs/'], headings: SOUND.headings };
      const expected = [
        fault('CONFIG_DUPLICATE_RULE_ID', ['bodyStructure', 'rules', 1, 'ruleId']),
        fault('CONFIG_MISSING_RULE_INTENT', ['bodyStructure', 'rules', 1]),
      ];
      // ACT
      const actual = sectionFaults({ rules: [SOUND, unexplained] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('walks one Rule in order: keys, id, intent, selector, axes, exclusions, payload, maxLevel, headings', () => {
      // ARRANGE
      const rule = {
        maxDepth: 3,
        ruleId: '',
        intent: '',
        exclude: 'scratch.md',
        maxLevel: 0,
        headings: [{ purpose: 'heading', level: 1, pattern: '' }],
      };
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'maxDepth']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'ruleId']),
        fault('CONFIG_EMPTY_INTENT', ['bodyStructure', 'rules', 0, 'intent']),
        fault('CONFIG_SELECTOR_MISSING', ['bodyStructure', 'rules', 0]),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'exclude']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'maxLevel']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'headings', 0, 'pattern']),
      ];
      // ACT
      const actual = sectionFaults({ rules: [rule] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('puts the exclusion after maxLevel and unknownHeadings and before headings, beside three other faults', () => {
      // ARRANGE
      const rule = {
        maxDepth: 3,
        ...SOUND,
        maxLevel: 3,
        unknownHeadings: 'forbidden',
        headings: [{ purpose: 'heading', level: 1, pattern: '' }],
      };
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'maxDepth']),
        fault('CONFIG_MAX_LEVEL_ON_CLOSED_SPINE', ['bodyStructure', 'rules', 0, 'maxLevel']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'headings', 0, 'pattern']),
      ];
      // ACT
      const actual = sectionFaults({ rules: [rule] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an invalid unknownHeadings after an invalid maxLevel and before headings', () => {
      // ARRANGE
      const rule = {
        ...SOUND,
        maxLevel: 0,
        unknownHeadings: 'forbid',
        headings: [{ purpose: 'heading', level: 1, pattern: '' }],
      };
      const expected = [
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'maxLevel']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'unknownHeadings']),
        fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'headings', 0, 'pattern']),
      ];
      // ACT
      const actual = sectionFaults({ rules: [rule] });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('sectionFaults', () => {
    it('refuses a Rule that writes neither maxLevel nor headings at the Rule', () => {
      // ARRANGE
      const payloadless = { ruleId: SOUND.ruleId, folders: SOUND.folders, intent: SOUND.intent };
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', ['bodyStructure', 'rules', 0])];
      // ACT
      const actual = sectionFaults({ rules: [payloadless] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a section that is not a mapping, and rules that are not a list', () => {
      // ARRANGE
      const expected = [
        [fault('CONFIG_INVALID_VALUE', ['bodyStructure'])],
        [fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules'])],
        [fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0])],
      ];
      // ACT
      const actual = [sectionFaults(['rules']), sectionFaults({ rules: 'none' }), sectionFaults({ rules: ['sound'] })];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a Rule intent written with no value as empty, the code the first Module gives it', () => {
      // ARRANGE
      const expected = [fault('CONFIG_EMPTY_INTENT', ['bodyStructure', 'rules', 0, 'intent'])];
      // ACT
      const actual = sectionFaults({ rules: [{ ...SOUND, intent: null }] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an empty types list, which could never win', () => {
      // ARRANGE
      const expected = [fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'documentTypes'])];
      // ACT
      const actual = sectionFaults({ rules: [{ ...SOUND, documentTypes: [] }] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses the retired keys by name', () => {
      // ARRANGE
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'levels']),
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'headings', 0, 'title']),
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'headings', 0, 'prefix']),
      ];
      // ACT
      const actual = sectionFaults({
        rules: [{ ...SOUND, levels: [], headings: [{ purpose: 'heading', level: 1, title: 'x', prefix: 'y' }] }],
      });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses allow alone as an empty Rule, since the default written out asks nothing of a body', () => {
      // ARRANGE
      const alone = { ruleId: SOUND.ruleId, folders: SOUND.folders, intent: SOUND.intent, unknownHeadings: 'allowed' };
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', ['bodyStructure', 'rules', 0])];
      // ACT
      const actual = sectionFaults({ rules: [alone] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an invalid unknownHeadings alone once, with no empty-constraint fault beside it', () => {
      // ARRANGE
      const alone = { ruleId: SOUND.ruleId, folders: SOUND.folders, intent: SOUND.intent, unknownHeadings: 'Forbid' };
      const expected = [fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'unknownHeadings'])];
      // ACT
      const actual = sectionFaults({ rules: [alone] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps an empty headings list its own fault beside forbid', () => {
      // ARRANGE
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', ['bodyStructure', 'rules', 0, 'headings'])];
      // ACT
      const actual = sectionFaults({ rules: [{ ...SOUND, unknownHeadings: 'forbidden', headings: [] }] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a section that writes no rules key as an empty rule list', () => {
      // ARRANGE
      const expected = [fault('CONFIG_EMPTY_RULE_LIST', ['bodyStructure', 'rules'])];
      // ACT
      const actual = sectionFaults({});
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports forbid beside an invalid maxLevel and an over-deep entry as the one invalid maxLevel', () => {
      // ARRANGE
      const rule = {
        ...SOUND,
        maxLevel: 9,
        unknownHeadings: 'forbidden',
        headings: [{ purpose: 'heading', level: 4 }],
      };
      const expected = [fault('CONFIG_INVALID_VALUE', ['bodyStructure', 'rules', 0, 'maxLevel'])];
      // ACT
      const actual = sectionFaults({ rules: [rule] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses unknownHeadings written at section level: it is a Rule key', () => {
      // ARRANGE
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'unknownHeadings'])];
      // ACT
      const actual = sectionFaults({ unknownHeadings: 'forbidden', rules: [SOUND] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses the retired vocabulary key on a Rule as unrecognised, and calls a Rule with nothing else empty', () => {
      // ARRANGE
      const alone = { ruleId: 'v', folders: SOUND.folders, intent: SOUND.intent, vocabulary: [] };
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'rules', 0, 'vocabulary']),
        fault('CONFIG_EMPTY_CONSTRAINT', ['bodyStructure', 'rules', 0]),
      ];
      // ACT
      const actual = sectionFaults({ rules: [alone] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('still calls an allow-only Rule empty, since the default written out asks nothing', () => {
      // ARRANGE
      const alone = { ruleId: 'v', folders: SOUND.folders, intent: SOUND.intent, unknownHeadings: 'allowed' };
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', ['bodyStructure', 'rules', 0])];
      // ACT
      const actual = sectionFaults({ rules: [alone] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('walks headings at every depth after the closed-spine exclusion', () => {
      // ARRANGE
      const rule = {
        ...SOUND,
        unknownHeadings: 'forbidden',
        maxLevel: 2,
        headings: [{ purpose: 'heading', level: 1, intent: '', headings: [{ purpose: 'heading', level: 1 }] }],
      };
      const expected = [
        fault('CONFIG_MAX_LEVEL_ON_CLOSED_SPINE', ['bodyStructure', 'rules', 0, 'maxLevel']),
        fault('CONFIG_EMPTY_INTENT', ['bodyStructure', 'rules', 0, 'headings', 0, 'intent']),
        fault('CONFIG_NESTED_ENTRY_NOT_DEEPER', ['bodyStructure', 'rules', 0, 'headings', 0, 'headings', 0, 'level']),
      ];
      // ACT
      const actual = sectionFaults({ rules: [rule] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses vocabulary written at section level: it is a Rule key', () => {
      // ARRANGE
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', ['bodyStructure', 'vocabulary'])];
      // ACT
      const actual = sectionFaults({ vocabulary: [], rules: [SOUND] });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
