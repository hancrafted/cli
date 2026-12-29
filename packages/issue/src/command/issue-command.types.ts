import type { AbsolutePath, AgentHarness, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { DecisionKind, DecisionStore } from '../record/decision.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { LabelPlan, Written } from '../triage/write.types.ts';
import type { AgentArgs, TriageArgs } from './args.types.ts';

export type IssuePorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'clock' | 'hash'> & {
  readonly agentHarness: AgentHarness;
};

export interface TriageRequest {
  readonly ports: IssuePorts;
  readonly args: TriageArgs;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly timeoutMilliseconds: number;
  readonly ticket?: Ticket;
}

export interface Triage {
  readonly ports: IssuePorts;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly tracker?: Tracker;
  readonly store?: DecisionStore;
}

export interface Writes {
  readonly kind: DecisionKind;
  readonly reasons: readonly string[];
  readonly written: Written;
  readonly plan?: LabelPlan;
  readonly missing?: readonly string[];
}

export interface Triaged extends Writes {
  readonly outcome: Outcome;
}

export interface TicketStart {
  readonly args: AgentArgs & TriageArgs;
  readonly startedAt: number;
  readonly ticket?: Ticket;
}
