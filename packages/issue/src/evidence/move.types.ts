import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { Finding } from './finding.types.ts';
import type { Conclusion, TriageConfig } from '../config/config.types.ts';

export interface MoveTarget {
  readonly to: string;
  readonly when: Conclusion;
  readonly at: string;
}

export interface MoveMade extends MoveTarget {
  readonly made: true | 'unknown';
}

export type MovePlan =
  | { readonly kind: 'move'; readonly to: string; readonly when: Conclusion }
  | { readonly kind: 'shown'; readonly to: string; readonly why: string };

export type Held = Readonly<Record<string, string>>;

export interface OwnMove extends MoveTarget {
  readonly id: string;
  readonly ticket: string;
  readonly made: true | 'unknown';
}

export interface Reversal {
  readonly at: number;
  readonly what: string;
}

export interface Offered {
  readonly finding: Finding;
  readonly move: MovePlan;
  readonly publishable: boolean;
}

export interface Moved {
  readonly config: TriageConfig;
  readonly move: OwnMove;
  readonly ticket: Ticket;
  readonly events: readonly TicketEvent[];
  readonly now: number;
}
