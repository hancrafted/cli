import type { Conclusion, TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { Finding } from './finding.types.ts';

export interface MoveTarget {
  readonly to: string;
  readonly when: Conclusion;
  readonly at: string;
  readonly since?: string;
  readonly seenAt?: string;
}

export interface MoveMade extends MoveTarget {
  readonly made: true | 'half' | 'unknown';
  readonly landedAt?: string;
}

export type MovePlan =
  | { readonly kind: 'move'; readonly to: string; readonly when: Conclusion }
  | { readonly kind: 'shown'; readonly to: string; readonly why: readonly string[] };

export type Held = Readonly<Record<string, string>>;

export interface OwnMove extends MoveMade {
  readonly id: string;
  readonly ticket: string;
}

export interface Reversal {
  readonly at: number;
  readonly what: string;
}

export interface Offered {
  readonly finding: Finding;
  readonly move: MovePlan;
  readonly publishable: boolean;
  readonly repository: string;
}

export interface Moved {
  readonly config: TriageConfig;
  readonly move: MoveMade;
  readonly ticket: TicketState;
  readonly events: readonly TicketEvent[];
}

export interface Settled {
  readonly move: OwnMove;
  readonly landed?: number;
  readonly reversal?: Reversal;
  readonly problem?: string;
}
