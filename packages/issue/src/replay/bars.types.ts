import type { MachineNames } from '@hancrafted/kernel';
import type { ReplayResult, ReplayRun, CheckVerdict } from './replay-result.types.ts';
import type { AlreadySolved, ReplayCase, ReplaySet } from './replay-set.types.ts';
import type { PlannedRun } from './runs.types.ts';

export interface ReplayJudged {
  readonly set: ReplaySet;
  readonly solved: readonly AlreadySolved[];
  readonly result: ReplayResult;
  readonly hashOf: (script: string) => string;
}

export interface ReplayScored extends ReplayJudged {
  readonly differs: readonly string[];
  readonly names: MachineNames;
}

export interface StoredRun<Run extends ReplayRun = ReplayRun> {
  readonly planned: PlannedRun;
  readonly run: Run;
}

export interface BugRuns {
  readonly case: ReplayCase;
  readonly verdicts: readonly { readonly turn: string; readonly verdict: CheckVerdict | 'no answer' | 'refused' }[];
  readonly right: boolean;
}

export interface Holding extends StoredRun {
  readonly kind: 'check' | 'gone';
  readonly script: string;
  readonly said: string;
  readonly hash: string;
  readonly confirmed?: AlreadySolved;
}

export interface OldScripts {
  readonly judged: number;
  readonly notGraded: number;
  readonly unusable: number;
  readonly refused: number;
  readonly withoutCheck: number;
}

export interface Bar {
  readonly name: 'bugs' | 'unconfirmed';
  readonly measured: number;
  readonly needs: number;
  readonly outOf: number;
  readonly met: boolean;
  readonly beside?: Omit<OldScripts, 'judged'>;
}

export interface WouldHave {
  readonly right: readonly StoredRun<Extract<ReplayRun, { readonly kind: 'proposed' }>>[];
  readonly ready: number;
  readonly bugsReady: number;
  readonly bugs: number;
  readonly wrongReady: readonly StoredRun[];
}
