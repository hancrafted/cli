import { describe, expect, it } from 'vitest';

import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import { findUnrecognisedTopLevelKeys, namesAnyModule } from './top-level-keys.pure';

function moduleClaiming(key: string): ModuleDescriptor<unknown> {
  return {
    key,
    validateSection: () => ({ faults: [] }),
    query: () => undefined,
    audit: () => undefined,
    assess: () => undefined,
    check: () => undefined,
  };
}

const FRONTMATTER = moduleClaiming('frontmatter');
const INDEXES = moduleClaiming('indexes');

describe('success cases', () => {
  describe('findUnrecognisedTopLevelKeys', () => {
    it('accepts a document holding only a declared Module’s key', () => {
      // ARRANGE
      const document = { frontmatter: { rules: [] } };
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a key the moment a Module claiming it is declared', () => {
      // ARRANGE
      const document = { indexes: {} };
      const rejected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: 'indexes' }];
      // ACT
      const withoutIndexes = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      const withIndexes = findUnrecognisedTopLevelKeys(document, [FRONTMATTER, INDEXES]);
      // ASSERT
      expect(withoutIndexes).toEqual(rejected);
      expect(withIndexes).toEqual([]);
    });
  });

  describe('namesAnyModule', () => {
    it('answers true for a document naming a declared Module', () => {
      // ARRANGE
      const document = { frontmatter: { rules: [] } };
      // ACT
      const actual = namesAnyModule(document, [FRONTMATTER, INDEXES]);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('findUnrecognisedTopLevelKeys', () => {
    it('reports a key no declared Module claims', () => {
      // ARRANGE
      const document = { backmatter: {} };
      const expected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: 'backmatter' }];
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports every unclaimed key rather than the first', () => {
      // ARRANGE
      const document = { backmatter: {}, sidematter: {} };
      const expected = [
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'backmatter' },
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'sidematter' },
      ];
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('namesAnyModule', () => {
    it('answers false for a document naming only keys nobody claims', () => {
      // ARRANGE
      const document = { frontmater: { rules: [] } };
      // ACT
      const actual = namesAnyModule(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('findUnrecognisedTopLevelKeys', () => {
    it('leaves a claimed sibling alone', () => {
      // ARRANGE
      const document = { frontmatter: { rules: [] }, typos: {} };
      const expected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: 'typos' }];
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects every key when no Module is declared at all', () => {
      // ARRANGE
      const document = { frontmatter: {} };
      const expected = [{ code: 'CONFIG_UNRECOGNISED_KEY', location: 'frontmatter' }];
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, []);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('finds nothing to reject in an empty mapping', () => {
      // ARRANGE
      const document = {};
      // ACT
      const actual = findUnrecognisedTopLevelKeys(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('namesAnyModule', () => {
    it('answers true for a key written with a value the Module will refuse', () => {
      // ARRANGE
      const document = { frontmatter: null };
      // ACT
      const actual = namesAnyModule(document, [FRONTMATTER]);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('does not mistake an inherited property for a declared key', () => {
      // ARRANGE
      const document = {};
      // ACT
      const actual = namesAnyModule(document, [moduleClaiming('toString')]);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
