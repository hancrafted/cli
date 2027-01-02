import type { ModuleDescriptor } from '../response-contract/lib/config-module.types.ts';
import { auditRules } from './audit.ts';
import { checkCorpus } from './check.ts';
import type { BodyStructureFaultCode } from './lib/validate/fault.types.ts';
import { queryPath } from './query.ts';
import type { BodyStructureConfig } from './section.ts';
import { validateBodyStructureSection } from './validate-config.ts';

export const bodyStructureModule: Omit<
  ModuleDescriptor<
    BodyStructureConfig,
    ReturnType<typeof queryPath>,
    ReturnType<typeof auditRules>,
    never,
    ReturnType<typeof checkCorpus>,
    BodyStructureFaultCode
  >,
  'assess'
> = {
  key: 'body-structure',
  configKey: 'bodyStructure',
  validateSection(raw: unknown) {
    return validateBodyStructureSection(raw);
  },
  query(path, config) {
    return queryPath(path, config.sectionFor(bodyStructureModule));
  },
  audit(root, files, config) {
    return auditRules(root, files, config.sectionFor(bodyStructureModule));
  },
  check(root, files, config) {
    return checkCorpus(root, files, config.sectionFor(bodyStructureModule));
  },
};
