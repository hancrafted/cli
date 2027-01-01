import { describe, expect, it } from 'vitest';

import { FIELD_VIOLATION_CODES } from './violation.pure';

describe('success cases', () => {
  describe('FIELD_VIOLATION_CODES', () => {
    it('ships the eighteen outcomes the specification names, in specification order', () => {
      // ARRANGE
      const eighteenCodes = [
        'MISSING_REQUIRED_FIELD',
        'EMPTY_REQUIRED_FIELD',
        'FORBIDDEN_FIELD_PRESENT',
        'VALUE_NOT_ALLOWED',
        'FORMAT_MISMATCH',
        'PATTERN_MISMATCH',
        'VALUE_TOO_SHORT',
        'VALUE_TOO_LONG',
        'TOO_FEW_ITEMS',
        'TOO_MANY_ITEMS',
        'ITEM_TOO_LONG',
        'CONSTRAINT_SHAPE_MISMATCH',
        'UNKNOWN_KEY_FORBIDDEN',
        'FORBIDDEN',
        'EXACTLY_ONE_OF_NONE_PRESENT',
        'EXACTLY_ONE_OF_MULTIPLE_PRESENT',
        'ANY_OF_UNSATISFIED',
        'ALL_OF_UNSATISFIED',
      ];
      // ACT
      const shipped = Object.keys(FIELD_VIOLATION_CODES);
      // ASSERT
      expect(shipped).toEqual(eighteenCodes);
    });

    it('answers every outcome with its wire code under the frontmatter Module prefix', () => {
      // ARRANGE
      const sample = {
        VALUE_TOO_SHORT: 'FRONTMATTER__VALUE_TOO_SHORT',
        ANY_OF_UNSATISFIED: 'FRONTMATTER__ANY_OF_UNSATISFIED',
      };
      const entries = Object.entries(FIELD_VIOLATION_CODES);
      // ACT
      const disagreeing = entries.filter(([key, value]) => value !== `FRONTMATTER__${key}`).map(([key]) => key);
      // ASSERT
      expect(disagreeing).toEqual([]);
      expect(FIELD_VIOLATION_CODES).toMatchObject(sample);
    });
  });
});

describe('failure cases', () => {
  describe('FIELD_VIOLATION_CODES', () => {
    it('withholds the unparseable-frontmatter code, which is file-level and outside the eighteen', () => {
      // ARRANGE
      const outsideTheEighteen = 'FRONTMATTER__UNPARSEABLE';
      // ACT
      const shipped = Object.values(FIELD_VIOLATION_CODES);
      // ASSERT
      expect(shipped).not.toContain(outsideTheEighteen);
    });

    it('withholds every config fault code, which addresses the Operator and not the Contributor', () => {
      // ARRANGE
      const operatorPrefix = 'CONFIG_';
      // ACT
      const prefixed = Object.values(FIELD_VIOLATION_CODES).filter((code) => code.startsWith(operatorPrefix));
      // ASSERT
      expect(prefixed).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('FIELD_VIOLATION_CODES', () => {
    it('carries the six codes that discriminate violation shapes holding no field address', () => {
      // ARRANGE
      const fieldlessDiscriminants = [
        'UNKNOWN_KEY_FORBIDDEN',
        'FORBIDDEN',
        'EXACTLY_ONE_OF_NONE_PRESENT',
        'EXACTLY_ONE_OF_MULTIPLE_PRESENT',
        'ANY_OF_UNSATISFIED',
        'ALL_OF_UNSATISFIED',
      ];
      // ACT
      const shipped = Object.keys(FIELD_VIOLATION_CODES);
      // ASSERT
      expect(shipped).toEqual(expect.arrayContaining(fieldlessDiscriminants));
    });

    it('gives no two keys the same value, which is what keeps the derived union eighteen wide', () => {
      // ARRANGE
      const eighteen = 18;
      // ACT
      const distinctValues = new Set(Object.values(FIELD_VIOLATION_CODES)).size;
      // ASSERT
      expect(distinctValues).toBe(eighteen);
    });
  });
});
