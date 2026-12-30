import type { AbsolutePath } from './brand.types.ts';
import type { IsolatedRepositoryPlace } from './agent-harness.types.ts';

export interface RepositoryCommit {
  readonly repository: AbsolutePath;
  readonly commit: string;
}

export interface CheckRun {
  readonly exitCode: number | null;
  readonly output: string;
  readonly milliseconds: number;
  readonly timedOut: boolean;
  readonly refusals: readonly string[];
  readonly isUnclear?: true;
}

export type CheckReport =
  | {
      readonly verdict: 'trusted';
      readonly exitCode: number;
      readonly runs: readonly [CheckRun, CheckRun];
      readonly reasons: readonly [];
    }
  | {
      readonly verdict: 'unusable';
      readonly runs: readonly CheckRun[];
      readonly reasons: readonly [string, ...string[]];
    };

export interface CheckLimit {
  readonly milliseconds: number;
}

export interface PreparedCommit {
  readonly place: IsolatedRepositoryPlace;
  readonly problem?: string;
  check(script: string, limit?: CheckLimit): Promise<CheckReport>;
  close(): Promise<void>;
}

export interface CheckWorkshop {
  prepare(place: RepositoryCommit, commands: readonly string[]): Promise<PreparedCommit>;
}
