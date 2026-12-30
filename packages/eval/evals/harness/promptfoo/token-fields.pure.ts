import type { AgentUsage } from '@hancrafted/kernel';
import type { PromptfooMeasures } from './shim-protocol.pure.ts';

function tokenUsageOf({ inputTokens, outputTokens, cachedInputTokens }: AgentUsage): PromptfooMeasures['tokenUsage'] {
  if (inputTokens === undefined || outputTokens === undefined) return undefined;
  return {
    prompt: inputTokens,
    completion: outputTokens,
    total: inputTokens + outputTokens,
    numRequests: 1,
    ...(cachedInputTokens === undefined ? {} : { completionDetails: { cacheReadInputTokens: cachedInputTokens } }),
  };
}

export function promptfooMeasures(usage: AgentUsage = {}): PromptfooMeasures {
  const tokenUsage = tokenUsageOf(usage);
  return {
    ...(tokenUsage === undefined ? {} : { tokenUsage }),
    ...(usage.costDollars === undefined ? {} : { cost: usage.costDollars }),
  };
}
