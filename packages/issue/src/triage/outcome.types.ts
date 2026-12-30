import type { AgentUsage } from '@hancrafted/kernel';
import type { Proposal } from './proposal.types.ts';
import type { Reading } from './reading.types.ts';

export type Judged =
  | { readonly kind: 'proposed'; readonly proposal: Proposal }
  | { readonly kind: 'failed'; readonly problems: readonly string[] };

export type Outcome = Judged & {
  readonly title?: string;
  readonly refusedConnections: readonly string[];
  readonly reading?: Reading;
  readonly modelAnswered?: boolean;
  readonly usage?: AgentUsage;
};
