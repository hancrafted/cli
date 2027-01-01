import type { ConfigFault } from '../response-contract/lib/config-fault.types.ts';
import type { ModuleDescriptor } from '../response-contract/lib/config-module.types.ts';
import { parseConfigDocument } from './lib/config/config-document.pure.ts';
import type { ConfigLoad, ConfigMapping, ConfigParse } from './lib/config/config-load.types.ts';
import type { HandedConfig } from './lib/config/handed-config.types.ts';
import { configOf, validateDeclaredSections } from './lib/config/module-sections.pure.ts';
import { faultForUnread } from './lib/config/read-fault.pure.ts';
import { findUnrecognisedTopLevelKeys, namesAnyModule } from './lib/config/top-level-keys.pure.ts';
import { isMapping } from './lib/yaml/yaml-mapping.pure.ts';
import { readTextAt } from './read-text.ts';

function missingSectionFault(
  document: ConfigMapping,
  modules: readonly ModuleDescriptor<unknown>[],
  location: string,
): readonly ConfigFault[] {
  return namesAnyModule(document, modules) ? [] : [{ code: 'CONFIG_NO_MODULE_SECTION', location }];
}

function readDocument(location: string): ConfigParse {
  const source = readTextAt(location);
  return source.kind === 'text'
    ? parseConfigDocument(source.text, location)
    : { faults: [faultForUnread(source, location)] };
}

type HandedDocument = Pick<ConfigParse, 'document'> & Pick<ConfigLoad, 'faults'>;

function handedDocument({ file, section, faults }: HandedConfig): HandedDocument {
  if (faults.length > 0) return { faults };
  return isMapping(section)
    ? { document: section, faults: [] }
    : { faults: [{ code: 'CONFIG_INVALID_VALUE', location: file }] };
}

export function loadConfig(
  location: string,
  modules: readonly ModuleDescriptor<unknown>[],
  handed?: HandedConfig,
): ConfigLoad {
  const source: HandedDocument = handed?.file === location ? handedDocument(handed) : readDocument(location);
  const { document } = source;
  if (document === undefined) return { faults: source.faults };

  const validated = validateDeclaredSections(document, modules);
  const faults = [
    ...missingSectionFault(document, modules, location),
    ...findUnrecognisedTopLevelKeys(document, modules),
    ...validated.faults,
  ];

  return faults.length > 0 ? { faults } : { config: configOf(validated.sections), faults: [] };
}
