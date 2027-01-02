import type { Manifest } from '../update/manifest.types.ts';
import type { Proposal } from '../update/proposal.types.ts';

export interface Judgement {
  readonly proposal: Proposal;
  readonly left: Manifest['parts'];
  readonly conflicts: readonly string[];
}
