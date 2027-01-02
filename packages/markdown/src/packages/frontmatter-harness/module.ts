import type { ModuleClaim } from '../response-contract/index.ts';
import type { ModuleDescriptor } from '../response-contract/lib/config-module.types.ts';
import { assessPath } from './assess.ts';
import { auditRules } from './audit.ts';
import { checkCorpus } from './check.ts';
import type { FrontmatterRequirements } from './lib/query/requirements.types.ts';
import type { FrontmatterFaultCode } from './lib/validate/fault.types.ts';
import { queryPath } from './query.ts';
import type { FrontmatterConfig } from './section.ts';
import { validateFrontmatterSection } from './validate-config.ts';

export const frontmatterModule: ModuleDescriptor<
  FrontmatterConfig,
  readonly ModuleClaim<FrontmatterRequirements>[],
  ReturnType<typeof auditRules>,
  ReturnType<typeof assessPath>,
  ReturnType<typeof checkCorpus>,
  FrontmatterFaultCode
> = {
  key: 'frontmatter',
  configKey: 'frontmatter',
  validateSection(raw: unknown) {
    return validateFrontmatterSection(raw);
  },
  query(path, config) {
    const claim = queryPath(path, config.sectionFor(frontmatterModule));
    return claim === undefined ? [] : [claim];
  },
  audit(_root, files, config) {
    return auditRules(files, config.sectionFor(frontmatterModule));
  },
  assess(file, now, config) {
    return assessPath(file, config.sectionFor(frontmatterModule), now);
  },
  check(root, files, config) {
    return checkCorpus(root, files, config.sectionFor(frontmatterModule));
  },
};
