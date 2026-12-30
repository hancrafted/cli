import type { ReplayResult, ReplayRun, Verdict } from './replay-result.types.ts';
import type { AlreadySolved, ReplayCase, ReplaySet } from './replay-set.types.ts';
import type { PlannedRun } from './runs.types.ts';

export interface ReplayScored {
  readonly set: ReplaySet;
  readonly solved: readonly AlreadySolved[];
  readonly result: ReplayResult;
  readonly differs: readonly string[];
}

export interface StoredRun {
  readonly planned: PlannedRun;
  readonly run: ReplayRun;
}

export interface BugRuns {
  readonly case: ReplayCase;
  readonly verdicts: readonly { readonly turn: string; readonly verdict: Verdict | 'no answer' | 'refused' }[];
  readonly right: boolean;
}

export interface Holding extends StoredRun {
  readonly kind: 'check' | 'gone';
  readonly confirmed?: AlreadySolved;
}

export interface Bar {
  readonly name: 'bugs' | 'unconfirmed';
  readonly measured: number;
  readonly needs: number;
  readonly outOf: number;
  readonly met: boolean;
}
