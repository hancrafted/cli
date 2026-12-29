import type { AbsolutePath, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Correction, ScoreResult, ScoreSet } from '../score/score.types.ts';
import type { ScoreArgs } from './args.types.ts';
import type { IssuePorts } from './issue-command.types.ts';

export interface ScoreRequest {
  readonly ports: IssuePorts;
  readonly args: ScoreArgs;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export interface Plan {
  readonly config: TriageConfig;
  readonly folder: AbsolutePath;
  readonly hashes: { readonly set: string; readonly config: string };
  readonly set: ScoreSet;
  readonly corrections: readonly Correction[];
  readonly result: ScoreResult;
  readonly file: AbsolutePath;
}
