import type { ModuleCheck, ModuleFinding } from '../../../response-contract/index.ts';
import type { GovernedSource } from './check.types.ts';
import { violationsForFile } from './file-verdict.pure.ts';
import type { FrontmatterViolation } from './violation.types.ts';

function countIn(finding: ModuleFinding<FrontmatterViolation>): number {
  return finding.violations.length;
}

export function moduleCheckFor(sources: readonly GovernedSource[]): ModuleCheck<FrontmatterViolation> {
  const files = sources
    .map((source) => ({
      path: source.path,
      ruleId: source.rule.ruleId,
      ruleIntent: source.rule.intent,
      violations: violationsForFile(source.frontmatter, source.rule),
    }))
    .filter((finding) => countIn(finding) > 0);

  return { governed: sources.map((source) => source.path), files };
}
