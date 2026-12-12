import type { FileRead } from '../../../foundation/read-text.ts';
import type { AssessEvidence, ModuleAssess, PromptSource, WinningRule } from '../../../response-contract/index.ts';
import type { Freshness } from './assess.types.ts';

interface Prompt {
  prompt: string;
  source: PromptSource;
}

interface Findings {
  rule: WinningRule;
  file: FileRead;
  freshness: Freshness | undefined;
  prompt: Prompt | undefined;
}

function staleResult(rule: WinningRule, evidence: AssessEvidence, prompt: Prompt | undefined): ModuleAssess {
  if (prompt === undefined) return { agentAction: 'REVIEW', state: 'stale', evidence, rule };

  return {
    agentAction: 'REVIEW',
    instruction: prompt.prompt,
    state: 'stale',
    source: prompt.source,
    evidence,
    rule,
  };
}

export function assessResultFor({ rule, file, freshness, prompt }: Findings): ModuleAssess {
  if (file.kind === 'absent') return { agentAction: 'PROCEED', state: 'absent', rule };
  if (file.kind === 'unreadable') return { agentAction: 'FIX_FILE', state: 'unreadable', rule };
  if (freshness === undefined || freshness.state === 'unassessable') {
    return { agentAction: 'FIX_FILE', state: 'unassessable', rule };
  }

  if (freshness.state === 'fresh') {
    return { agentAction: 'PROCEED', state: 'fresh', evidence: freshness.evidence, rule };
  }

  return staleResult(rule, freshness.evidence, prompt);
}
