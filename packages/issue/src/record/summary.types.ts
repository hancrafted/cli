import type { AgentUsage } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { Written } from '../triage/write.types.ts';
import type { DecisionKind, Records } from './decision.types.ts';
import type { Verdict } from './verdict.types.ts';

export interface TicketRead {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly id: string;
  readonly ticket?: TicketState;
  readonly events?: readonly TicketEvent[];
  readonly skill?: SkillActs;
}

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
  readonly why: Readonly<Record<string, string>>;
}

export interface UnfinishedMove extends Pick<DecisionSummary, 'id' | 'time' | 'verdicts' | 'why'> {
  readonly state: string;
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
  readonly unfinishedMoves: readonly UnfinishedMove[];
}
