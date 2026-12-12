import type { PromptSource } from '../../../response-contract/index.ts';
import type { AssessConditions, FrontmatterRule } from '../../section.ts';

interface EffectivePrompt {
  prompt: string;
  source: PromptSource;
}

function blockFor(
  rule: FrontmatterRule,
  moduleAssess: AssessConditions | undefined,
): { block: AssessConditions | undefined; source: PromptSource } {
  if ('assess' in rule && rule.assess !== undefined) return { block: rule.assess, source: 'rule' };
  return { block: moduleAssess, source: 'module-wide' };
}

export function effectivePrompt(
  rule: FrontmatterRule,
  moduleAssess: AssessConditions | undefined,
): EffectivePrompt | undefined {
  const { block, source } = blockFor(rule, moduleAssess);

  const prompt = block?.stale;
  if (prompt === undefined || prompt === '') return undefined;

  return { prompt, source };
}
