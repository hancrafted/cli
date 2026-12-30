import type { AgentUsage } from '@hancrafted/kernel';
import type { Written } from '../triage/write.types.ts';
import type { DecisionKind } from './decision.types.ts';
import type { Verdict } from './verdict.types.ts';

export interface EvidenceSummary {
  readonly state: string;
  readonly check: string;
  readonly exitCode: number | null;
  readonly gone: string;
  readonly unmet: readonly string[];
}

export interface DecisionSummary {
  readonly id: string;
  readonly time: string;
  readonly kind: DecisionKind;
  readonly proposal: Readonly<Record<string, readonly string[]>>;
  readonly evidence: EvidenceSummary | null;
  readonly usage: AgentUsage | null;
  readonly milliseconds: number;
  readonly verdicts: Readonly<Record<string, Verdict>>;
}

export interface NewestRun {
  readonly id: string;
  readonly ticket: string;
  readonly time: string;
  readonly kind: DecisionKind | 'unfinished';
  readonly reasons: readonly string[];
  readonly written: Written;
  readonly usage: AgentUsage | null;
  readonly milliseconds: number | null;
}

export interface TicketSummary extends NewestRun {
  readonly labels: readonly string[] | null;
  readonly unknownLabels: readonly string[];
  readonly overruled: readonly string[];
  readonly lookAt: boolean;
  readonly decisions: readonly DecisionSummary[];
}
