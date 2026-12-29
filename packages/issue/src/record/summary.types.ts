import type { AgentUsage } from '@hancrafted/kernel';
import type { Written } from '../triage/write.types.ts';
import type { DecisionKind } from './decision.types.ts';
import type { Verdict } from './verdict.types.ts';

export interface TicketSummary {
  readonly ticket: string;
  readonly time: string;
  readonly kind: DecisionKind;
  readonly reasons: readonly string[];
  readonly labels: readonly string[] | null;
  readonly proposal: Readonly<Record<string, readonly string[]>> | null;
  readonly evidence: null;
  readonly written: Written;
  readonly usage: AgentUsage | null;
  readonly milliseconds: number;
  readonly verdicts: Readonly<Record<string, Verdict | 'unknown'>>;
}
