import type { TriageConfig } from '../config/config.types.ts';
import type { MoveMade } from '../evidence/move.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { PartVerdict, Version } from '../record/verdict.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';

export interface Asked {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly reader: TicketReader;
  readonly version: Version;
  readonly parts: readonly string[];
}

export interface VerdictsRead {
  readonly verdicts: readonly PartVerdict[];
  readonly unread?: string;
}

export interface JudgedDecision {
  readonly id: string;
  readonly time: string;
  readonly version: Version;
  readonly to?: string;
  readonly move?: MoveMade;
}

export interface Candidate {
  readonly ticket: string;
  readonly decidedAt: number;
  readonly isLive: boolean;
  readonly isLiveMove: boolean;
}

export interface Known extends Candidate {
  readonly state?: TicketState;
  readonly problem?: string;
}
