import type { Clock } from '@hancrafted/kernel';
import type { TriageRun } from '../triage/run-triage.types.ts';
import type { LabelClassifier } from './classifier.types.ts';
import type { CaseRun, ScoreCase } from './score.types.ts';

export interface Runners {
  readonly triage: TriageRun;
  readonly clock: Clock;
  readonly jev?: LabelClassifier;
  readonly width: number;
  readonly keep: (id: string, run: CaseRun) => void;
}

export interface JevInput {
  readonly clock: Clock;
  readonly ticket: ScoreCase['ticket'];
}
