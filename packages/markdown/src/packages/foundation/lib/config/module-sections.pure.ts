import type { Checked } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { LoadedConfig, ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import { isMapping } from '../yaml/yaml-mapping.pure.ts';
import { keyFault, noMap, unrecognisedKeys } from './key-faults.pure.ts';

type Modules = readonly ModuleDescriptor<unknown>[];
type Written = Readonly<Record<string, unknown>>;

function missingSectionFaults(written: Written, modules: Modules): readonly KeyFault[] {
  if (modules.some(({ configKey }) => Object.hasOwn(written, configKey))) return [];
  const wayOut = `needs at least one of ${modules.map(({ configKey }) => configKey).join(', ')}`;
  return [
    {
      ...keyFault('CONFIG_NO_MODULE_SECTION', [], wayOut),
      foundAt: Object.keys(written).slice(0, 1),
    },
  ];
}

function configOf(sections: ReadonlyMap<ModuleDescriptor<unknown>, unknown>): LoadedConfig {
  return {
    sectionFor<TSection>(module: ModuleDescriptor<TSection>): TSection | undefined {
      return sections.get(module) as TSection | undefined;
    },
  };
}

export function checkModules(written: unknown, modules: Modules): Checked<LoadedConfig | undefined> {
  if (!isMapping(written)) return { value: undefined, faults: [noMap([])] };
  const validated = modules
    .filter(({ configKey }) => Object.hasOwn(written, configKey))
    .map((module) => ({
      module,
      ...module.validateSection(written[module.configKey]),
    }));
  const known = Object.fromEntries(modules.map(({ configKey }) => [configKey, true]));
  const faults = [
    ...missingSectionFaults(written, modules),
    ...unrecognisedKeys(written, known, []),
    ...validated.flatMap((each) => each.faults),
  ];
  const value = configOf(new Map(validated.map(({ module, section }) => [module, section])));
  return faults.length > 0 ? { value: undefined, faults } : { value, faults: [] };
}
