import type { ConfigFaultCode } from '../response-contract/index.ts';
import type { ModuleDescriptor, SectionValidation } from '../response-contract/lib/config-module.types.ts';
import type { IndexesConfig } from './lib/section/section.types.ts';
import { isIndexesConfig, sectionFaults } from './lib/validate/section-faults.pure.ts';

export const indexesModule: Pick<ModuleDescriptor<IndexesConfig>, 'key' | 'configKey' | 'validateSection'> = {
  key: 'indexes',
  configKey: 'indexes',
  validateSection(raw: unknown): SectionValidation<IndexesConfig, ConfigFaultCode> {
    if (isIndexesConfig(raw)) return { section: raw, faults: [] };
    return { faults: sectionFaults(raw) };
  },
};
