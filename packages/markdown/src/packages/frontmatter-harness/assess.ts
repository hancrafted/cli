import { isCorpusPath } from '../foundation/corpus-membership.ts';
import { firstMatch } from '../foundation/lib/rules/rule-selection.pure.ts';
import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { readTextIn } from '../foundation/read-text.ts';
import type { ModuleAssess, WinningRule } from '../response-contract/index.ts';
import { effectivePrompt } from './lib/assess/assess-prompt.pure.ts';
import { assessResultFor } from './lib/assess/assess-result.pure.ts';
import { freshnessOf } from './lib/assess/freshness.pure.ts';
import type { FrontmatterConfig } from './section.ts';

export function assessPath(
  file: { root: string; path: string },
  section: FrontmatterConfig | undefined,
  now: string,
): ModuleAssess | undefined {
  const path = normalisePath(file.path);
  const winner = isCorpusPath(path) ? firstMatch(path, section?.rules ?? []) : undefined;

  if (winner === undefined) return undefined;

  const rule: WinningRule = { ruleId: winner.ruleId, intent: winner.intent };
  const found = readTextIn(file.root, path);
  const freshness = found.kind === 'text' ? freshnessOf(found.text, now) : undefined;

  return assessResultFor({
    rule,
    file: found,
    freshness,
    prompt: effectivePrompt(winner, section?.staleInstruction),
  });
}
