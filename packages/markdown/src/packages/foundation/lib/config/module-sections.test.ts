import { describe, expect, it } from 'vitest';

import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import { configOf, validateDeclaredSections } from './module-sections.pure';

const handed: { key: string; raw: unknown }[] = [];

function stubModule<TSection>(key: string, coerce: (raw: unknown) => TSection): ModuleDescriptor<TSection> {
  return {
    key,
    validateSection(raw: unknown) {
      handed.push({ key, raw });
      return { section: coerce(raw), faults: [] };
    },
    query() {
      return undefined;
    },
    audit() {
      return undefined;
    },
    assess() {
      return undefined;
    },
    check() {
      return undefined;
    },
  };
}

const ALPHA = stubModule('alpha', (raw) => ({ alpha: raw as string }));
const BETA = stubModule('beta', (raw) => ({ beta: raw as number }));
const MODULES: readonly ModuleDescriptor<unknown>[] = [ALPHA, BETA];

const REJECTING: ModuleDescriptor<unknown> = {
  key: 'rejecting',
  validateSection() {
    return { faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'rejecting' }] };
  },
  query() {
    return undefined;
  },
  audit() {
    return undefined;
  },
  assess() {
    return undefined;
  },
  check() {
    return undefined;
  },
};

describe('success cases', () => {
  describe('validateDeclaredSections', () => {
    it('hands each Module the raw value written under its own key, never a value read by document position', () => {
      // ARRANGE
      handed.length = 0;
      const document = { beta: 2, alpha: 'mine' };
      const expected = [
        { key: 'alpha', raw: 'mine' },
        { key: 'beta', raw: 2 },
      ];
      // ACT
      validateDeclaredSections(document, MODULES);
      // ASSERT
      expect(handed).toEqual(expected);
    });

    it('stores each Module’s validated section under that Module’s own descriptor', () => {
      // ARRANGE
      const document = { beta: 2, alpha: 'mine' };
      const expectedAlpha = { alpha: 'mine' };
      const expectedBeta = { beta: 2 };
      // ACT
      const outcome = validateDeclaredSections(document, MODULES);
      // ASSERT
      expect(outcome.sections.get(ALPHA)).toEqual(expectedAlpha);
      expect(outcome.sections.get(BETA)).toEqual(expectedBeta);
    });
  });

  describe('configOf', () => {
    it('answers a descriptor the section stored under its own identity', () => {
      // ARRANGE
      const expectedAlpha = { alpha: 'mine' };
      const expectedBeta = { beta: 2 };
      const sections = new Map<ModuleDescriptor<unknown>, unknown>([
        [BETA, expectedBeta],
        [ALPHA, expectedAlpha],
      ]);
      // ACT
      const config = configOf(sections);
      // ASSERT
      expect(config.sectionFor(ALPHA)).toEqual(expectedAlpha);
      expect(config.sectionFor(BETA)).toEqual(expectedBeta);
    });
  });
});

describe('failure cases', () => {
  describe('validateDeclaredSections', () => {
    it('collects the fault a Module reports for its own key, and stores no section for it', () => {
      // ARRANGE
      const document = { rejecting: 'anything' };
      const expectedFaults = [{ code: 'CONFIG_INVALID_VALUE', location: 'rejecting' }];
      // ACT
      const outcome = validateDeclaredSections(document, [REJECTING]);
      // ASSERT
      expect(outcome.faults).toEqual(expectedFaults);
      expect(outcome.sections.has(REJECTING)).toBe(false);
    });
  });

  describe('configOf', () => {
    it('answers undefined for a Module whose validation reported a fault instead of a section', () => {
      // ARRANGE
      const sections = new Map<ModuleDescriptor<unknown>, unknown>();
      // ACT
      const config = configOf(sections);
      // ASSERT
      expect(config.sectionFor(REJECTING)).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('validateDeclaredSections', () => {
    it('never calls a Module whose key was not written', () => {
      // ARRANGE
      handed.length = 0;
      const document = { beta: 9 };
      const expected = ['beta'];
      // ACT
      validateDeclaredSections(document, MODULES);
      // ASSERT
      expect(handed.map((call) => call.key)).toEqual(expected);
    });
  });

  describe('configOf', () => {
    it('never answers one descriptor with the section stored under a different descriptor', () => {
      // ARRANGE
      const expectedBeta = { beta: 2 };
      const sections = new Map<ModuleDescriptor<unknown>, unknown>([[BETA, expectedBeta]]);
      // ACT
      const config = configOf(sections);
      // ASSERT
      expect(config.sectionFor(ALPHA)).toBeUndefined();
      expect(config.sectionFor(BETA)).toEqual(expectedBeta);
    });
  });
});
