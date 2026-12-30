import type { AbsolutePath, Io } from '@hancrafted/kernel';
import type { IssuePorts, IssueSettings } from '../command/issue-command.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Hashes } from '../score/score.types.ts';
import type { ChecksArgs } from './replay-args.types.ts';
import type { ReplayResult, ReplayRun } from './replay-result.types.ts';
import type { AlreadySolved, ReplaySet } from './replay-set.types.ts';

export interface ChecksRequest<Args extends ChecksArgs = ChecksArgs> {
  readonly ports: IssuePorts;
  readonly settings: IssueSettings;
  readonly args: Args;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export interface ChecksBasis {
  readonly config: TriageConfig;
  readonly set: ReplaySet;
  readonly solved: readonly AlreadySolved[];
  readonly hashes: Hashes;
}

export interface ChecksPlan extends ChecksBasis {
  readonly result: ReplayResult;
  readonly file: AbsolutePath;
}

export interface ChecksBoard {
  now(): ReplayResult;
  write(): void;
  asked(id: string, run: ReplayRun): void;
  graded(id: string, run: ReplayRun): void;
}
