import type { ModuleClaim } from '../../../response-contract/index.ts';
import type { BodyStructureRule } from '../../section.ts';
import { candidatesFor } from '../rules/body-rules.pure.ts';
import type { BodyStructureRequirements } from './requirements.types.ts';

function requirementsOf(rule: BodyStructureRule): BodyStructureRequirements {
  return {
    ...(rule.documentTypes === undefined ? {} : { documentTypes: rule.documentTypes }),
    ...(rule.maxLevel === undefined ? {} : { maxLevel: rule.maxLevel }),
    ...(rule.unknownHeadings === undefined ? {} : { unknownHeadings: rule.unknownHeadings }),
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
