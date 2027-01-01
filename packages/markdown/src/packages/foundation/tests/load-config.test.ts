import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import type { ModuleDescriptor } from '../../response-contract/lib/config-module.types.ts';
import type { HandedConfig } from '../lib/config/handed-config.types.ts';
import { loadConfig } from '../load-config.ts';

const VALID = 'fixtures/conformance/frontmatter/markdown-harness.config.yaml';
const A_DIRECTORY = 'fixtures/conformance/frontmatter';
const NOT_YAML = 'fixtures/conformance/frontmatter/docs/log.md';
const MISSING = 'fixtures/conformance/frontmatter/no-such-config.yaml';

const scratch = mkdtempSync(join(tmpdir(), 'mh-load-config-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function configAt(name: string, yaml: string): string {
  const path = join(scratch, name);
  writeFileSync(path, yaml);
  return path;
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface AlphaSection {
  alpha: string;
}

interface BetaSection {
  beta: number;
}

const handed: { key: string; raw: unknown }[] = [];

const alphaModule: ModuleDescriptor<AlphaSection> = {
  key: 'alpha',
  validateSection(raw: unknown) {
    handed.push({ key: 'alpha', raw });
    if (isMapping(raw) && typeof raw.alpha === 'string') return { section: { alpha: raw.alpha }, faults: [] };
    return { faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'alpha' }] };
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

const betaModule: ModuleDescriptor<BetaSection> = {
  key: 'beta',
  validateSection(raw: unknown) {
    handed.push({ key: 'beta', raw });
    if (isMapping(raw) && typeof raw.beta === 'number') return { section: { beta: raw.beta }, faults: [] };
    return { faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'beta' }] };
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

const MODULES = [alphaModule, betaModule] as const satisfies readonly ModuleDescriptor<unknown>[];

describe('success cases', () => {
  describe('loadConfig', () => {
    it('hands each Module back its own section and nothing else', () => {
      // ARRANGE
      const expectedAlpha = { alpha: 'written by the operator' };
      const expectedBeta = { beta: 7 };
      const path = configAt('both.yaml', 'alpha:\n  alpha: written by the operator\nbeta:\n  beta: 7\n');
      // ACT
      const load = loadConfig(path, MODULES);
      // ASSERT
      expect(load.faults).toEqual([]);
      expect(load.config?.sectionFor(alphaModule)).toEqual(expectedAlpha);
      expect(load.config?.sectionFor(betaModule)).toEqual(expectedBeta);
    });

    it('validates a section against the value written under that Module’s own key', () => {
      // ARRANGE
      const expected = [
        { key: 'alpha', raw: { alpha: 'mine' } },
        { key: 'beta', raw: { beta: 1 } },
      ];
      handed.length = 0;
      const path = configAt('own-section.yaml', 'alpha:\n  alpha: mine\nbeta:\n  beta: 1\n');
      // ACT
      loadConfig(path, MODULES);
      // ASSERT
      expect(handed).toEqual(expected);
    });

    it('answers undefined for a declared Module whose key was not written', () => {
      // ARRANGE
      const expectedBeta = { beta: 3 };
      const path = configAt('beta-only.yaml', 'beta:\n  beta: 3\n');
      // ACT
      const load = loadConfig(path, MODULES);
      // ASSERT
      expect(load.config?.sectionFor(alphaModule)).toBeUndefined();
      expect(load.config?.sectionFor(betaModule)).toEqual(expectedBeta);
    });
  });

  describe('a handed config', () => {
    const file = 'hancrafted.config.yaml';
    const load = (handed: Partial<HandedConfig>, location = file) =>
      loadConfig(location, MODULES, { file, section: {}, faults: [], ...handed }).faults;

    it('judges the handed section in place of the file', () => {
      // ARRANGE
      const fault = { code: 'CONFIG_INVALID_VALUE', location: 'markdown.frontmatter' };
      // ACT
      const actual = [load({}), load({ section: 3 }), load({ section: undefined, faults: [fault] })];
      // ASSERT
      expect(actual).toEqual([
        [{ code: 'CONFIG_NO_MODULE_SECTION', location: file }],
        [{ code: 'CONFIG_INVALID_VALUE', location: file }],
        [fault],
      ]);
    });

    it('reads another file itself', () => {
      // ARRANGE
      const handed = { section: 3 };
      // ACT
      const actual = load(handed, MISSING);
      // ASSERT
      expect(actual).toEqual(loadConfig(MISSING, MODULES).faults);
    });
  });
});

describe('failure cases', () => {
  describe('loadConfig', () => {
    it('reports CONFIG_NOT_FOUND for a path with nothing at it', () => {
      // ARRANGE
      const expected = [{ code: 'CONFIG_NOT_FOUND', location: MISSING }];
      // ACT
      const actual = loadConfig(MISSING, MODULES);
      // ASSERT
      expect(actual.faults).toEqual(expected);
      expect(actual.config).toBeUndefined();
    });

    it('reports CONFIG_UNREADABLE when the path is a directory', () => {
      // ARRANGE
      const expected = [{ code: 'CONFIG_UNREADABLE', location: A_DIRECTORY }];
      // ACT
      const actual = loadConfig(A_DIRECTORY, MODULES);
      // ASSERT
      expect(actual.faults).toEqual(expected);
    });

    it('reports CONFIG_NOT_YAML for bytes that are not a mapping', () => {
      // ARRANGE
      const expected = [{ code: 'CONFIG_NOT_YAML', location: NOT_YAML }];
      // ACT
      const actual = loadConfig(NOT_YAML, MODULES);
      // ASSERT
      expect(actual.faults).toEqual(expected);
    });

    it('reports CONFIG_NO_MODULE_SECTION for a config no declared Module is named in', () => {
      // ARRANGE
      const path = configAt('names-nobody.yaml', 'gamma:\n  anything: at all\n');
      const expected = [
        { code: 'CONFIG_NO_MODULE_SECTION', location: path },
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'gamma' },
      ];
      // ACT
      const actual = loadConfig(path, MODULES);
      // ASSERT
      expect(actual.faults).toEqual(expected);
      expect(actual.config).toBeUndefined();
    });

    it('rejects a key no declared Module claims, and claims it once a Module does', () => {
      // ARRANGE
      const unclaimed = [
        { code: 'CONFIG_NO_MODULE_SECTION', location: join(scratch, 'derived-a.yaml') },
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'beta' },
      ];
      const yaml = 'beta:\n  beta: 4\n';
      // ACT
      const withoutBeta = loadConfig(configAt('derived-a.yaml', yaml), [alphaModule]);
      const withBeta = loadConfig(configAt('derived-b.yaml', yaml), MODULES);
      // ASSERT
      expect(withoutBeta.faults).toEqual(unclaimed);
      expect(withBeta.faults).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('loadConfig', () => {
    it('echoes the config path exactly as given, never resolved', () => {
      // ARRANGE
      const relative = './fixtures/conformance/frontmatter/no-such-config.yaml';
      // ACT
      const actual = loadConfig(relative, MODULES);
      // ASSERT
      expect(actual.faults[0]?.location).toBe(relative);
    });

    it('stops before validating when the bytes never parsed', () => {
      // ARRANGE
      const only = 1;
      // ACT
      const actual = loadConfig(NOT_YAML, MODULES);
      // ASSERT
      expect(actual.faults).toHaveLength(only);
    });

    it('never calls a Module for a key that was not written', () => {
      // ARRANGE
      const expected = ['beta'];
      handed.length = 0;
      const path = configAt('absent-key.yaml', 'beta:\n  beta: 9\n');
      // ACT
      loadConfig(path, MODULES);
      // ASSERT
      expect(handed.map((call) => call.key)).toEqual(expected);
    });

    it('reports every fault across every stage in one run, in reporting order', () => {
      // ARRANGE
      const path = configAt('fails-whole.yaml', 'gamma: 1\nalpha: not-a-mapping\nbeta:\n  beta: not-a-number\n');
      const expected = [
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'gamma' },
        { code: 'CONFIG_INVALID_VALUE', location: 'alpha' },
        { code: 'CONFIG_INVALID_VALUE', location: 'beta' },
      ];
      // ACT
      const actual = loadConfig(path, MODULES);
      // ASSERT
      expect(actual.faults).toEqual(expected);
    });

    it('withholds every section when any Module found a fault', () => {
      // ARRANGE
      const path = configAt('one-good-one-bad.yaml', 'alpha:\n  alpha: fine\nbeta:\n  beta: not-a-number\n');
      // ACT
      const actual = loadConfig(path, MODULES);
      // ASSERT
      expect(actual.config).toBeUndefined();
      expect(actual.faults).toHaveLength(1);
    });

    it('loads a real committed config through a stand-in that accepts any mapping', () => {
      // ARRANGE
      const anySection: ModuleDescriptor<Record<string, unknown>> = {
        key: 'frontmatter',
        validateSection: (raw: unknown) =>
          isMapping(raw)
            ? { section: raw, faults: [] }
            : { faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'frontmatter' }] },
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
      const noFaults = 0;
      // ACT
      const actual = loadConfig(VALID, [anySection]);
      // ASSERT
      expect(actual.faults).toHaveLength(noFaults);
      expect(actual.config?.sectionFor(anySection)).toBeDefined();
    });
  });
});
