import type { ConfigFault } from '../response-contract/lib/config-fault.types.ts';
import type { ModuleDescriptor } from '../response-contract/lib/config-module.types.ts';
import { parseConfigDocument } from './lib/config/config-document.pure.ts';
import type { ConfigLoad, ConfigMapping } from './lib/config/config-load.types.ts';
import { configOf, validateDeclaredSections } from './lib/config/module-sections.pure.ts';
import { faultForUnread } from './lib/config/read-fault.pure.ts';
import { findUnrecognisedTopLevelKeys, namesAnyModule } from './lib/config/top-level-keys.pure.ts';
import { readTextAt } from './read-text.ts';

function missingSectionFault(
  document: ConfigMapping,
  modules: readonly ModuleDescriptor<unknown>[],
  location: string,
): readonly ConfigFault[] {
  return namesAnyModule(document, modules) ? [] : [{ code: 'CONFIG_NO_MODULE_SECTION', location }];
}

export function loadConfig(location: string, modules: readonly ModuleDescriptor<unknown>[]): ConfigLoad {
  const source = readTextAt(location);
  if (source.kind !== 'text') return { faults: [faultForUnread(source, location)] };

  const parsed = parseConfigDocument(source.text, location);
  const document = parsed.document;
  if (document === undefined) return { faults: parsed.faults };

  const validated = validateDeclaredSections(document, modules);
  const faults = [
    ...missingSectionFault(document, modules, location),
    ...findUnrecognisedTopLevelKeys(document, modules),
    ...validated.faults,
  ];

  return faults.length > 0 ? { faults } : { config: configOf(validated.sections), faults: [] };
}
