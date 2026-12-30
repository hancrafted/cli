import type { AbsolutePath, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { NeverMiss } from '../score/answers.types.ts';
import type { Correction, Hashes, ScoreResult, ScoreSet } from '../score/score.types.ts';
import type { ScoreArgs } from './args.types.ts';
import type { IssuePorts, IssueSettings } from './issue-command.types.ts';

export interface ScoreRequest<Args extends ScoreArgs = ScoreArgs> {
  readonly ports: IssuePorts;
  readonly settings: IssueSettings;
  readonly args: Args;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export interface ScoreBasis {
  readonly config: TriageConfig;
  readonly folder: AbsolutePath;
  readonly hashes: Hashes;
  readonly set: ScoreSet;
  readonly corrections: readonly Correction[];
  readonly neverMiss?: NeverMiss;
  readonly notScored?: readonly string[];
  readonly keyFile: string;
}

export interface Plan extends ScoreBasis {
  readonly result: ScoreResult;
  readonly file: AbsolutePath;
}
