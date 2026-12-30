import type { TriageConfig } from '../config/config.types.ts';
import type { MoveMade } from '../evidence/move.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { PartVerdict, Version } from '../record/verdict.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';

export interface TicketsAsked {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly reader: TicketReader;
  readonly version: Version;
  readonly fell?: number;
  readonly isActTimed?: boolean;
}

export interface JudgedDecision {
  readonly id: string;
  readonly time: string;
  readonly version: Version;
  readonly to?: string;
  readonly move?: MoveMade;
}

export interface Known {
  readonly ticket: string;
  readonly state: TicketState;
}

export interface VerdictsRead {
  readonly verdicts: readonly PartVerdict[];
  readonly unread?: string;
}

export interface RowAsked {
  readonly part: string;
  readonly needed: number;
  readonly fell: number;
}
