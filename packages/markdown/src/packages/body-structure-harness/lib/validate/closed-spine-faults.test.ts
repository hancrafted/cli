import { describe, expect, it } from 'vitest';

import { closedSpineFaults, unknownHeadingsFaults } from './closed-spine-faults.pure.ts';

const AT = ['bodyStructure', 'rules', 0];

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });

describe('success cases', () => {
  describe('closed spine faults', () => {
    it('finds nothing in allow, forbid or an absent key', () => {
      // ARRANGE
      const expected = [[], [], []];
      // ACT
      const actual = [
        unknownHeadingsFaults({ unknownHeadings: 'allowed' }, AT),
        unknownHeadingsFaults({ unknownHeadings: 'forbidden' }, AT),
        unknownHeadingsFaults({}, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('finds no exclusion in maxLevel beside allow, beside no key, or forbid beside no maxLevel', () => {
      // ARRANGE
      const expected = [[], [], []];
      // ACT
      const actual = [
        closedSpineFaults({ maxLevel: 3, unknownHeadings: 'allowed' }, AT),
        closedSpineFaults({ maxLevel: 3 }, AT),
        closedSpineFaults({ unknownHeadings: 'forbidden' }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('closed spine faults', () => {
    it('refuses every value but the two spellings, at the key, once', () => {
      // ARRANGE
      const expected = Array.from({ length: 8 }, () => [fault('CONFIG_INVALID_VALUE', [...AT, 'unknownHeadings'])]);
      // ACT
      const actual = ['Forbidden', 'forbid', 'allow', true, false, ['forbidden'], 1, null].map((unknownHeadings) =>
        unknownHeadingsFaults({ unknownHeadings }, AT),
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses maxLevel beside forbid at maxLevel', () => {
      // ARRANGE
      const expected = [fault('CONFIG_MAX_LEVEL_ON_CLOSED_SPINE', [...AT, 'maxLevel'])];
      // ACT
      const actual = closedSpineFaults({ maxLevel: 3, unknownHeadings: 'forbidden' }, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('closed spine faults', () => {
    it('decides the exclusion only when both keys are valid, so one mistake is one fault', () => {
      // ARRANGE
      const expected = [[], [], []];
      // ACT
      const actual = [
        closedSpineFaults({ maxLevel: 9, unknownHeadings: 'forbidden' }, AT),
        closedSpineFaults({ maxLevel: 3, unknownHeadings: 'Forbid' }, AT),
        closedSpineFaults({ maxLevel: 0, unknownHeadings: 'forbidden' }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
