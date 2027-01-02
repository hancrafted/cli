import type { PromptSource } from '../../../response-contract/index.ts';
import type { FrontmatterRule } from '../../section.ts';

interface EffectivePrompt {
  prompt: string;
  source: PromptSource;
}

export function effectivePrompt(
  rule: FrontmatterRule,
  moduleInstruction: string | undefined,
): EffectivePrompt | undefined {
  const { staleInstruction = moduleInstruction } = rule;
  if (staleInstruction === undefined || staleInstruction === '') return undefined;

  return { prompt: staleInstruction, source: rule.staleInstruction === undefined ? 'module-wide' : 'rule' };
}
