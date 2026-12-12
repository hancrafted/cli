import { isCorpusPath } from '../foundation/corpus-membership.ts';
import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { firstMatch } from '../foundation/lib/rules/rule-selection.pure.ts';
import type { ModuleClaim } from '../response-contract/index.ts';
import { requirementsForRule } from './lib/query/requirements.pure.ts';
import type { FrontmatterRequirements } from './lib/query/requirements.types.ts';
import type { FrontmatterConfig } from './section.ts';

export function queryPath(
  path: string,
  section: FrontmatterConfig | undefined,
): ModuleClaim<FrontmatterRequirements> | undefined {
  const normalised = normalisePath(path);
  if (!isCorpusPath(normalised)) return undefined;

  const winner = firstMatch(normalised, section?.rules ?? []);

  if (winner === undefined) return undefined;

  return {
    rule: { ruleId: winner.ruleId, intent: winner.intent },
    requirements: requirementsForRule(winner),
  };
}
