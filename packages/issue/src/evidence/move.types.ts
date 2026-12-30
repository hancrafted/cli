import type { Conclusion, TriageConfig } from '../config/config.types.ts';
import type { Verdict, Version } from '../record/verdict.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { Finding } from './finding.types.ts';

export interface MoveTarget {
  readonly to: string;
  readonly guard: Conclusion;
  readonly at: string;
  readonly since?: string;
  readonly seenAt?: string;
  readonly by?: string;
}

export interface NotedMove extends MoveTarget {
  readonly version: Version;
  readonly begun?: true;
}

export interface MoveMade extends MoveTarget {
  readonly made: true | 'half' | 'unknown';
  readonly landedAt?: string;
  readonly leftAt?: string;
}

export type MovePlan =
  | { readonly kind: 'move'; readonly to: string; readonly guard: Conclusion }
  | { readonly kind: 'shown'; readonly to: string; readonly why: readonly string[] };

export interface OwnMove extends MoveMade {
  readonly id: string;
  readonly ticket: string;
}

export interface Reversal {
  readonly at: number;
  readonly what: string;
}

export interface OfferedMove {
  readonly finding: Finding;
  readonly move: MovePlan;
  readonly publishable: boolean;
  readonly repository: string;
}

export interface Act extends TicketEvent {
  readonly doneBy: 'triage' | 'human' | 'unclear';
  readonly move?: string;
}

export interface Moved {
  readonly config: TriageConfig;
  readonly move: OwnMove;
  readonly acts: readonly Act[];
}

export interface Weighed {
  readonly weight: 'overrules' | 'confirms' | 'confirms while closed' | 'doubts' | 'clears';
  readonly at: number;
  readonly what: string;
}

export interface Decided {
  readonly id: string;
  readonly time: string;
  readonly version: Version;
  readonly to: string;
  readonly from: number;
  readonly move?: MoveMade;
}

export interface MoveVerdict {
  readonly verdict: Verdict;
  readonly why?: string;
  readonly actedAt?: number;
}

export interface Settled {
  readonly move: OwnMove;
  readonly landed?: number;
  readonly reversal?: Reversal;
  readonly problem?: string;
  readonly isUnread?: true;
}
