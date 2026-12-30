import type { MachineNames } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Finding } from '../evidence/finding.types.ts';
import type { OfferedMove } from '../evidence/move.types.ts';
import type { Unreadable } from '../record/decision.types.ts';
import type { Version } from '../record/verdict.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Reading } from '../triage/reading.types.ts';
import type { LabelPlan, Written } from '../triage/write.types.ts';
import type { OnThisMachine } from '../standing/standing.types.ts';
import type { Tracked } from './issue-command.types.ts';

export interface Write extends Tracked {
  readonly config: TriageConfig;
  readonly reading: Reading;
  readonly proposal: Proposal;
  readonly finding?: Finding;
  readonly id: string;
  readonly agent: string;
  readonly model: string | null;
  readonly names: MachineNames;
  readonly version: Version;
  readonly onThisMachine: () => OnThisMachine;
  now(): number;
  spent(): number;
  wait(milliseconds: number): Promise<void>;
}

export interface Sent<Part extends keyof Written> {
  readonly written: Pick<Written, Part>;
  readonly reasons: readonly string[];
}

export interface Ready {
  readonly ticket: Ticket;
  readonly plan: LabelPlan;
  readonly unreadable: readonly Unreadable[];
  readonly offered?: OfferedMove;
}

export interface Told extends Ready {
  readonly labels: Written['labels'];
  readonly ahead: boolean;
}

export interface WriteOutcome {
  readonly written: Partial<Written>;
  readonly reasons: readonly string[];
}
