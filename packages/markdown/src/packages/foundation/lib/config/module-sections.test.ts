import { describe, expect, it } from 'vitest';

import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import { invalidValue } from './key-faults.pure.ts';
import { checkModules } from './module-sections.pure.ts';

const SILENT = { query: () => undefined, audit: () => undefined, assess: () => undefined, check: () => undefined };

const moduleAt = (configKey: string): ModuleDescriptor<unknown> => ({
  ...SILENT,
  key: `module-${configKey}`,
  configKey,
  validateSection: (raw) => ({ section: { [configKey]: raw }, faults: [] }),
});

const refusing = (configKey: string): ModuleDescriptor<unknown> => ({
  ...moduleAt(configKey),
  validateSection: () => ({ faults: [invalidValue([configKey], 'is wrong')] }),
});

const ALPHA = moduleAt('alpha');
const BETA = moduleAt('beta');
const MODULES = [ALPHA, BETA];

describe('success cases', () => {
  it('answers each Module with its own section, whatever order the config wrote them in', () => {
    // ARRANGE
    const written = { beta: 2, alpha: 'mine' };
    const expected = [{ alpha: 'mine' }, { beta: 2 }];
    // ACT
    const { value, faults } = checkModules(written, MODULES);
    // ASSERT
    expect(faults).toEqual([]);
    expect(MODULES.map((module) => value?.sectionFor(module))).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('withholds every section when one Module finds a fault', () => {
    // ARRANGE
    const written = { alpha: 1, beta: 2 };
    const expected = { value: undefined, faults: [invalidValue(['beta'], 'is wrong')] };
    // ACT
    const actual = checkModules(written, [ALPHA, refusing('beta')]);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.each([null, [], 'alpha', 3])('refuses %j, which is no map', (written) => {
    // ARRANGE
    const expected = { value: undefined, faults: [invalidValue([], 'must be a map of keys')] };
    // ACT
    const actual = checkModules(written, MODULES);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('reports a missing section, then each unknown key, before any fault of a Module', () => {
    // ARRANGE
    const modules = [refusing('alpha'), BETA];
    const expected = [
      ['CONFIG_NO_MODULE_SECTION', 'CONFIG_UNRECOGNISED_KEY'],
      ['CONFIG_UNRECOGNISED_KEY', 'CONFIG_INVALID_VALUE'],
    ];
    // ACT
    const actual = [{ gamma: 1 }, { alpha: 1, gamma: 1 }].map((written) => checkModules(written, modules).faults);
    // ASSERT
    expect(actual.map((faults) => faults.map(({ code }) => code))).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('answers nothing for a Module whose section is not written', () => {
    // ARRANGE
    const written = { beta: 2 };
    // ACT
    const { value } = checkModules(written, MODULES);
    // ASSERT
    expect(value?.sectionFor(ALPHA)).toBeUndefined();
  });
});
