import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { LoadedConfig, ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';

export type ConfigMapping = Record<string, unknown>;

export interface ConfigParse {
  document?: ConfigMapping;
  faults: readonly ConfigFault[];
}

export interface SectionOutcome {
  sections: ReadonlyMap<ModuleDescriptor<unknown>, unknown>;
  faults: readonly ConfigFault<string>[];
}

export interface ConfigLoad {
  config?: LoadedConfig;
  faults: readonly ConfigFault<string>[];
}
