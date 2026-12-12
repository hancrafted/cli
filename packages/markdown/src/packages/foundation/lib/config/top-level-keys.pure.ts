import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import type { ConfigMapping } from './config-load.types.ts';

export function findUnrecognisedTopLevelKeys(
  document: ConfigMapping,
  modules: readonly ModuleDescriptor<unknown>[],
): readonly ConfigFault[] {
  const claimed = modules.map((module) => module.key);
  return Object.keys(document)
    .filter((key) => !claimed.includes(key))
    .map((key) => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: key }));
}

export function namesAnyModule(document: ConfigMapping, modules: readonly ModuleDescriptor<unknown>[]): boolean {
  return modules.some((module) => Object.hasOwn(document, module.key));
}
