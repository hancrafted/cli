import type { TriageConfig } from '../config/config.types.ts';
import type { NeverMiss } from './answers.types.ts';
import type { Correction, ScoreResult, ScoreSet } from './score.types.ts';

export interface Scored {
  readonly set: ScoreSet;
  readonly corrections: readonly Correction[];
  readonly config: TriageConfig;
  readonly result: ScoreResult;
  readonly differs: readonly string[];
  readonly neverMiss?: NeverMiss;
  readonly notScored?: readonly string[];
}

export interface Spending {
  readonly total: { readonly sum: number; readonly runs: number } | undefined;
}
