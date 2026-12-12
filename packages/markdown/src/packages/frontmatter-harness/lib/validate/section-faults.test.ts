// Colocated unit test for validating the whole `frontmatter:` section.
//
// The duplicate-id case is named on the ticket: the fault points at the LATER
// occurrence, because the first rule to claim a name is not the mistake.

import { describe, expect, it } from 'vitest';
import { sectionFaults } from './section-faults.pure';

const RULES_AT = 'frontmatter.rules';
const one = { ruleId: 'a', intent: 'first', folders: ['docs/'], fileNames: ['a.md'] };
const two = { ruleId: 'b', intent: 'second', folders: ['docs/'], fileNames: ['b.md'] };

describe('success cases', () => {
  describe('sectionFaults', () => {
    it('accepts a section holding sound rules', () => {
      // ARRANGE
      const section = { rules: [one, two] };
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('sectionFaults', () => {
    it('rejects a value that is not a mapping at all', () => {
      // `undefined` no longer has a branch of its own. It used to answer
      // CONFIG_EMPTY_RULE_LIST on the reasoning that an absent section and an
      // empty list are one mistake — sound while one Module existed, and unsound
      // the moment a second does, because each would then answer for the other's
      // config. The loader owns the absent case now, as CONFIG_NO_MODULE_SECTION
      // against the file, and never calls here for a key that was not written.
      // What is left is the ordinary "written, and not a section" answer.
      // ARRANGE
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: 'frontmatter' }];
      // ACT
      const actual = sectionFaults(undefined);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an empty rule list', () => {
      // ARRANGE
      const section = { rules: [] };
      const expected = [{ code: 'CONFIG_EMPTY_RULE_LIST', location: RULES_AT }];
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('points a duplicate ruleId at the later occurrence', () => {
      // ARRANGE
      const twin = { ruleId: 'a', intent: 'second claim', folders: ['docs/'], fileNames: ['b.md'] };
      const section = { rules: [one, twin] };
      const expected = [{ code: 'CONFIG_DUPLICATE_RULE_ID', location: `${RULES_AT}[1].ruleId` }];
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a rules key that is not a list', () => {
      // ARRANGE
      const section = { rules: 'oops' };
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: RULES_AT }];
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('sectionFaults', () => {
    it('reports a key the section vocabulary does not define', () => {
      // ARRANGE
      const section = { rules: [one], ruels: [] };
      const expected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: 'frontmatter.ruels' }];
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('addresses each rule by its own index', () => {
      // ARRANGE
      const nameless = { intent: 'i', folders: ['docs/'], fileNames: ['c.md'] };
      const section = { rules: [one, two, nameless] };
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: `${RULES_AT}[2].ruleId` }];
      // ACT
      const actual = sectionFaults(section);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports every later twin when an id is claimed three times', () => {
      // ARRANGE
      const second = { ruleId: 'a', intent: 'second', folders: ['docs/'], fileNames: ['b.md'] };
      const third = { ruleId: 'a', intent: 'third', folders: ['docs/'], fileNames: ['c.md'] };
      const expected = [`${RULES_AT}[1].ruleId`, `${RULES_AT}[2].ruleId`];
      // ACT
      const actual = sectionFaults({ rules: [one, second, third] });
      // ASSERT
      expect(actual.map((fault) => fault.location)).toEqual(expected);
    });

    it('rejects a section that is not a mapping', () => {
      // ARRANGE
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: 'frontmatter' }];
      // ACT
      const actual = sectionFaults('nope');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
