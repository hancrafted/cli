import type { AgentUsage } from '@hancrafted/kernel';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Proposal } from './proposal.types.ts';

export type Judged =
  | { readonly kind: 'proposed'; readonly proposal: Proposal }
  | { readonly kind: 'failed'; readonly problems: readonly string[] };

export type Outcome = Judged & {
  readonly title?: string;
  readonly refusedConnections: readonly string[];
  readonly ticket?: Ticket;
  readonly usage?: AgentUsage;
};
