import { describe, expect, it } from 'vitest';

import { headingsFaults, maxLevelFaults } from './spine-faults.pure.ts';

const AT = ['bodyStructure', 'rules', 0];
const ENTRY = [...AT, 'headings', 0];

function entryFaults(entry: Record<string, unknown>, maxLevel?: number) {
  return headingsFaults({ headings: [entry], ...(maxLevel === undefined ? {} : { maxLevel }) }, AT);
}

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });

describe('success cases', () => {
  describe('spine faults', () => {
    it('finds nothing in a sound spine and a sound maxLevel', () => {
      // ARRANGE
      const rule = {
        maxLevel: 3,
        headings: [
          { purpose: 'heading', level: 1 },
          { purpose: 'heading', level: 2, pattern: '^Findings$', presence: 'optional', intent: 'What was measured.' },
          { purpose: 'enumeration', level: 2, pattern: '^Source: ', minCount: 1, maxCount: 4 },
          { purpose: 'enumeration', level: 3, minCount: 0 },
        ],
      };
      const expected = { maxLevel: [], headings: [] };
      // ACT
      const actual = { maxLevel: maxLevelFaults(rule, AT), headings: headingsFaults(rule, AT) };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('finds nothing in a Rule that writes neither', () => {
      // ARRANGE
      const expected = { maxLevel: [], headings: [] };
      // ACT
      const actual = { maxLevel: maxLevelFaults({}, AT), headings: headingsFaults({}, AT) };
      // ASSERT
      expect(actual).toEqual(expected);
    });
    it('accepts allowed titles, a nested list deeper than its parent, and nesting under both purposes down to level 6', () => {
      // ARRANGE
      const entry = {
        purpose: 'enumeration',
        level: 2,
        minCount: 1,
        allowed: [{ value: 'Release', intent: 'One per version.' }],
        headings: [{ purpose: 'heading', level: 3, headings: [{ purpose: 'heading', level: 6 }] }],
      };
      const expected: readonly unknown[] = [];
      // ACT
      const actual = entryFaults(entry);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('spine faults', () => {
    it('refuses a missing or unknown purpose once, silencing every purpose-dependent check', () => {
      // ARRANGE
      const expected = [
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'purpose'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'purpose'])],
      ];
      // ACT
      const actual = [
        entryFaults({ level: 1, minCount: 1, presence: 'optional' }),
        entryFaults({ purpose: 'step', level: 1, minCount: 1, presence: 'optional' }),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a key the purpose forbids, in the order minCount, maxCount, presence', () => {
      // ARRANGE
      const expected = [
        [
          fault('CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE', [...ENTRY, 'minCount']),
          fault('CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE', [...ENTRY, 'maxCount']),
        ],
        [fault('CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE', [...ENTRY, 'presence'])],
      ];
      // ACT
      const actual = [
        entryFaults({ purpose: 'heading', level: 1, minCount: 1, maxCount: 2 }),
        entryFaults({ purpose: 'enumeration', level: 2, minCount: 1, presence: 'optional' }),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an enumeration with no count, inverted counts, and a pinned text', () => {
      // ARRANGE
      const expected = [
        [fault('CONFIG_ENUMERATION_WITHOUT_COUNT', ENTRY)],
        [fault('CONFIG_COUNT_BOUNDS_INVERTED', ENTRY)],
        [fault('CONFIG_ENUMERATION_PINS_TEXT', [...ENTRY, 'pattern'])],
      ];
      // ACT
      const actual = [
        entryFaults({ purpose: 'enumeration', level: 2 }),
        entryFaults({ purpose: 'enumeration', level: 2, minCount: 3, maxCount: 2 }),
        entryFaults({ purpose: 'enumeration', level: 2, pattern: '^Findings$', minCount: 1 }),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses values outside their types, each once', () => {
      // ARRANGE
      const expected = [
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'level'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'pattern'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'pattern'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'presence'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'minCount'])],
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'maxCount'])],
      ];
      // ACT
      const actual = [
        entryFaults({ purpose: 'heading', level: 7 }),
        entryFaults({ purpose: 'heading', level: 1, pattern: '(unclosed' }),
        entryFaults({ purpose: 'heading', level: 1, pattern: '^Source\\-' }),
        entryFaults({ purpose: 'heading', level: 1, presence: 'forbidden' }),
        entryFaults({ purpose: 'enumeration', level: 2, minCount: 1.5, maxCount: 2 }),
        entryFaults({ purpose: 'enumeration', level: 2, maxCount: 0 }),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an entry deeper than maxLevel, only when both are valid', () => {
      // ARRANGE
      const expected = [[fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...ENTRY, 'level'])], []];
      // ACT
      const actual = [
        entryFaults({ purpose: 'heading', level: 2 }, 1),
        headingsFaults({ maxLevel: 9, headings: [{ purpose: 'heading', level: 2 }] }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an unrecognised key, a blank intent and a maxLevel outside 1 to 6', () => {
      // ARRANGE
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', [...ENTRY, 'title']),
        fault('CONFIG_EMPTY_INTENT', [...ENTRY, 'intent']),
        fault('CONFIG_INVALID_VALUE', [...AT, 'maxLevel']),
      ];
      // ACT
      const actual = [
        ...entryFaults({ purpose: 'heading', level: 1, title: 'x', intent: '' }),
        ...maxLevelFaults({ maxLevel: 7 }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });
    it('refuses pattern beside allowed at allowed, and a nested entry no deeper than its parent at its level', () => {
      // ARRANGE
      const entry = {
        purpose: 'heading',
        level: 2,
        pattern: '^A$',
        allowed: [{ value: 'A' }],
        headings: [{ purpose: 'heading', level: 2 }],
      };
      const expected = [
        fault('CONFIG_PATTERN_WITH_ALLOWED', [...ENTRY, 'allowed']),
        fault('CONFIG_NESTED_ENTRY_NOT_DEEPER', [...ENTRY, 'headings', 0, 'level']),
      ];
      // ACT
      const actual = entryFaults(entry);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an allowed list that is no list or empty, a bad item, and a repeated title at the later title', () => {
      // ARRANGE
      const items = [{ value: 'A' }, 'A', { value: ' A' }, { value: 'A', note: 1, intent: '' }];
      const expected = [
        [fault('CONFIG_INVALID_VALUE', [...ENTRY, 'allowed'])],
        [fault('CONFIG_EMPTY_CONSTRAINT', [...ENTRY, 'allowed'])],
        [
          fault('CONFIG_INVALID_VALUE', [...ENTRY, 'allowed', 1]),
          fault('CONFIG_INVALID_VALUE', [...ENTRY, 'allowed', 2, 'value']),
          fault('CONFIG_UNRECOGNISED_KEY', [...ENTRY, 'allowed', 3, 'note']),
          fault('CONFIG_EMPTY_INTENT', [...ENTRY, 'allowed', 3, 'intent']),
          fault('CONFIG_DUPLICATE_VOCABULARY_TITLE', [...ENTRY, 'allowed', 3, 'value']),
        ],
      ];
      // ACT
      const actual = ['A', [], items].map((allowed) => entryFaults({ purpose: 'heading', level: 1, allowed }));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('spine faults', () => {
    it('refuses an empty headings list at the list, and a headings value that is no list', () => {
      // ARRANGE
      const expected = [
        [fault('CONFIG_EMPTY_CONSTRAINT', [...AT, 'headings'])],
        [fault('CONFIG_INVALID_VALUE', [...AT, 'headings'])],
        [fault('CONFIG_INVALID_VALUE', ENTRY)],
      ];
      // ACT
      const actual = [
        headingsFaults({ headings: [] }, AT),
        headingsFaults({ headings: 'none' }, AT),
        headingsFaults({ headings: ['x'] }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('stops deciding an entry beyond maxLevel once forbid has excluded maxLevel, and still decides it beside allow', () => {
      // ARRANGE
      const entries = [{ purpose: 'heading', level: 4 }];
      const expected = [[], [fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...ENTRY, 'level'])]];
      // ACT
      const actual = [
        headingsFaults({ maxLevel: 2, unknownHeadings: 'forbidden', headings: entries }, AT),
        headingsFaults({ maxLevel: 2, unknownHeadings: 'allowed', headings: entries }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('still decides an entry beyond a valid maxLevel when unknownHeadings is invalid, which excludes nothing', () => {
      // ARRANGE
      const expected = [fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...ENTRY, 'level'])];
      // ACT
      const actual = headingsFaults(
        { maxLevel: 2, unknownHeadings: 'Forbid', headings: [{ purpose: 'heading', level: 4 }] },
        AT,
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses unknownHeadings as an entry key: it is a Rule key', () => {
      // ARRANGE
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', [...ENTRY, 'unknownHeadings'])];
      // ACT
      const actual = entryFaults({ purpose: 'heading', level: 1, unknownHeadings: 'forbidden' });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('walks mayHold after intent and before a level beyond maxLevel', () => {
      // ARRANGE
      const expected = [
        fault('CONFIG_EMPTY_INTENT', [...ENTRY, 'intent']),
        fault('CONFIG_EMPTY_CONSTRAINT', [...ENTRY, 'mayHold']),
        fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...ENTRY, 'level']),
      ];
      // ACT
      const actual = entryFaults({ purpose: 'heading', level: 4, intent: '', mayHold: [] }, 3);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('decides mayHold on an entry whose purpose is invalid, since it depends on no purpose', () => {
      // ARRANGE
      const expected = [
        fault('CONFIG_INVALID_VALUE', [...ENTRY, 'purpose']),
        fault('CONFIG_INVALID_VALUE', [...ENTRY, 'mayHold', 0]),
      ];
      // ACT
      const actual = entryFaults({ purpose: 'section', level: 2, mayHold: ['code'] });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('accepts mayHold on both purposes', () => {
      // ARRANGE
      const expected = [[], []];
      // ACT
      const actual = [
        entryFaults({ purpose: 'heading', level: 2, mayHold: ['prose'] }),
        entryFaults({ purpose: 'enumeration', level: 2, minCount: 1, mayHold: ['ordered-list'] }),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });
    it('validates a nested list in the same grammar as the top one, maxLevel included, and decides no depth against an invalid parent level', () => {
      // ARRANGE
      const entry = {
        purpose: 'heading',
        level: 9,
        headings: [
          { purpose: 'enumeration', level: 3 },
          { purpose: 'heading', level: 1 },
        ],
      };
      const expected = [
        fault('CONFIG_INVALID_VALUE', [...ENTRY, 'level']),
        fault('CONFIG_ENUMERATION_WITHOUT_COUNT', [...ENTRY, 'headings', 0]),
        fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...ENTRY, 'headings', 0, 'level']),
      ];
      // ACT
      const actual = entryFaults(entry, 2);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
