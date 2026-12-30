import type { Side } from './replay-result.types.ts';
import type { ReplayCase } from './replay-set.types.ts';

export interface PlannedRun {
  readonly id: string;
  readonly side: Side;
  readonly case: ReplayCase;
}
