import type { ModuleClaim } from '../../../response-contract/index.ts';
import type { BodyStructureRule } from '../../section.ts';
import { candidatesFor } from '../rules/body-rules.pure.ts';
import type { BodyStructureRequirements } from './requirements.types.ts';

function requirementsOf(rule: BodyStructureRule): BodyStructureRequirements {
  return {
    ...(rule.types === undefined ? {} : { types: rule.types }),
    ...(rule.maxLevel === undefined ? {} : { maxLevel: rule.maxLevel }),
    ...(rule.undefinedHeadings === undefined ? {} : { undefinedHeadings: rule.undefinedHeadings }),
    ...(rule.headings === undefined ? {} : { headings: rule.headings }),
  };
}

// spec: packages/markdown/docs/decision-records/0011-claim-is-what-a-module-asks-of-a-path.md#claim-is-what-one-candidate-rule-asks-of-one-path
export function candidateClaims(
  path: string,
  rules: readonly BodyStructureRule[],
): readonly ModuleClaim<BodyStructureRequirements>[] {
  return candidatesFor(path, rules).map((rule) => ({
    rule: { ruleId: rule.ruleId, intent: rule.intent },
    requirements: requirementsOf(rule),
  }));
}
