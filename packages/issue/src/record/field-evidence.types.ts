import type { TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Decision } from './decision.types.ts';
import type { SetLabels } from './set-labels.types.ts';

export type ProposedDecision = Decision & { readonly proposal: Proposal };

export interface Proposed {
  readonly at: number;
  readonly proposal: Proposal;
}

export interface History {
  readonly config: TriageConfig;
  readonly ticket: TicketState;
  readonly set: readonly SetLabels[];
  readonly earlier: readonly Proposed[];
  readonly current: Proposed;
  readonly movedByTriage: boolean;
}
