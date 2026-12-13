import { describe, expect, it } from 'vitest';
import type { RetirePolicy } from '../catalog/catalog.types.ts';
import { retiredAdrFiles } from './retire.pure.ts';

const policy: RetirePolicy = {
  keep: ['HADR-001-content'],
  reservedPrefixes: ['HADR', 'HMOD'],
  legacy: ['GEN-001-adr'],
  projectOwned: ['HMOD-009'],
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

    it('retires a legacy ADR whose prefix is not reserved', () => {
      // ARRANGE
      const listing = ['GEN-001-adr.md', 'GEN-001-adr.rules.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual(listing);
    });

    it('retires an ADR of a reserved domain that no pack ships any more', () => {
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
    it('keeps a shipped ADR, its rules and its test', () => {
      // ARRANGE
      const listing = ['HADR-001-content.md', 'HADR-001-content.rules.ts', 'HADR-001-content.rules.test.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('keeps a repo-only ADR outside the reserved domains', () => {
      // ARRANGE
      const listing = ['ARCH-001-binary.md', 'ARCH-001-binary.rules.ts', 'MD-001-fixtures.md'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('keeps a project-owned ADR inside a reserved domain', () => {
      // ARRANGE
      const listing = ['HMOD-009-ours.md', 'HMOD-009-ours.rules.ts'];
      // ACT
      const actual = retiredAdrFiles(listing, policy);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('retiredAdrFiles', () => {
    it('ignores a file that is not an ADR file, and a prefix neighbour of a reserved id', () => {
      // ARRANGE
      const listing = ['README.md', 'config.json', 'hadr-001-lowercase.md', 'HADRX-001-neighbour.md'];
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
