import type { Proposal } from '../update/proposal.types.ts';

export interface Judgement {
  readonly proposal: Proposal;
  readonly conflicts: readonly string[];
}
