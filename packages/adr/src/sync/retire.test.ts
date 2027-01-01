import { describe, expect, it } from 'vitest';

import type { RetirePolicy } from '../catalog/catalog.types.ts';
import { retiredAdrFiles } from './retire.pure.ts';

const policy: RetirePolicy = {
  stems: ['HADR-001-old-name', 'GEN-001-adr', 'HMOD-007-dropped'],
  rules: ['HCODE-004-pointers.rules.ts', 'HCODE-004-pointers.rules.test.ts'],
};

describe('success cases', () => {
  describe('retiredAdrFiles', () => {
    it('retires a renamed pack ADR: the same id under an old slug, every file of it', () => {
      // ARRANGE
      const listing = ['HADR-001-old-name.md', 'HADR-001-old-name.rules.ts', 'HADR-001-old-name.rules.test.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(listing);
    });

    it('retires a legacy ADR whose prefix is not a pack domain', () => {
      // ARRANGE
      const listing = ['GEN-001-adr.md', 'GEN-001-adr.rules.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(listing);
    });

    it('retires a pack ADR that no pack ships any more', () => {
      // ARRANGE
      const listing = ['HMOD-007-dropped.md'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(listing);
    });
  });
});

describe('failure cases', () => {
  describe('retiredAdrFiles', () => {
    it('retires the rule and the test of an ADR that another tool checks now, and keeps the ADR', () => {
      // ARRANGE
      const listing = ['HCODE-004-pointers.md', 'HCODE-004-pointers.rules.ts', 'HCODE-004-pointers.rules.test.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(['HCODE-004-pointers.rules.ts', 'HCODE-004-pointers.rules.test.ts']);
    });

    it('keeps a shipped ADR, its rules and its test', () => {
      // ARRANGE
      const listing = ['HADR-001-content.md', 'HADR-001-content.rules.ts', 'HADR-001-content.rules.test.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('keeps a repo-only ADR outside the pack domains', () => {
      // ARRANGE
      const listing = ['ARCH-001-binary.md', 'ARCH-001-binary.rules.ts', 'MD-001-fixtures.md'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('keeps an ADR in a pack domain that the packs never shipped', () => {
      // ARRANGE
      const listing = ['HMOD-009-ours.md', 'HMOD-009-ours.rules.ts', 'HADR-001-old-name-ours.md'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('retiredAdrFiles', () => {
    it('ignores a file that is not an ADR file, and a retired stem in another casing or extension', () => {
      // ARRANGE
      const listing = ['README.md', 'config.json', 'hadr-001-old-name.md', 'GEN-001-adr.txt', 'GEN-001-adr.md.bak'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('answers nothing for an empty folder', () => {
      // ARRANGE
      const listing: string[] = [];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(listing);
    });
  });
});
