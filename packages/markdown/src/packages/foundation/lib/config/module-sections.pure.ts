import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { LoadedConfig, ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import type { ConfigMapping, SectionOutcome } from './config-load.types.ts';

export function validateDeclaredSections(
  document: ConfigMapping,
  modules: readonly ModuleDescriptor<unknown>[],
): SectionOutcome {
  const sections = new Map<ModuleDescriptor<unknown>, unknown>();
  const faults: ConfigFault<string>[] = [];

  for (const module of modules) {
    if (!Object.hasOwn(document, module.key)) continue;
    const validated = module.validateSection(document[module.key]);
    faults.push(...validated.faults);
    if (validated.section !== undefined) sections.set(module, validated.section);
  }

  return { sections, faults };
}

export function configOf(sections: ReadonlyMap<ModuleDescriptor<unknown>, unknown>): LoadedConfig {
  return {
    sectionFor<TSection>(module: ModuleDescriptor<TSection>): TSection | undefined {
      return sections.get(module) as TSection | undefined;
    },
  };
}
