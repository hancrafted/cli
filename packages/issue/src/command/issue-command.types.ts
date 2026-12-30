import type { AbsolutePath, AgentHarness, CheckWorkshop, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { MovePlan } from '../evidence/move.types.ts';
import type { DecisionKind, DecisionStore } from '../record/decision.types.ts';
import type { JevAccess } from '../score/classifier.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { Reading } from '../triage/reading.types.ts';
import type { LabelPlan, Written } from '../triage/write.types.ts';
import type { TriageArgs } from './args.types.ts';

export type IssuePorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'clock' | 'hash'> & {
  readonly agentHarness: AgentHarness;
  readonly checkWorkshop: CheckWorkshop;
  readonly scoreHarness?: AgentHarness;
  readonly jev?: JevAccess;
};

export interface IssueSettings {
  readonly version: string;
}

export interface Tracked {
  readonly tracker: Tracker;
  readonly store: DecisionStore;
  readonly readerNow: (mostCalls?: number) => TicketReader;
  readonly callsLeft: () => number;
  readonly forNextTicket: () => Tracked;
}

export interface Triage {
  readonly ports: IssuePorts;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly tracked?: Tracked;
}

export interface TicketStart {
  readonly args: TriageArgs;
  readonly startedAt: number;
  readonly reading?: Reading;
}

export interface TriageRequest extends Triage, TicketStart {
  readonly spentMilliseconds: () => number;
}

export interface Writes {
  readonly kind: DecisionKind;
  readonly reasons: readonly string[];
  readonly written: Written;
  readonly plan?: LabelPlan;
  readonly move?: MovePlan;
  readonly heldBack?: readonly string[];
}

export interface Triaged extends Writes {
  readonly outcome: Outcome;
}
