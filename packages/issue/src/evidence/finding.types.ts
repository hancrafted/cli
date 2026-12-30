import type { Conclusion } from '../config/config.types.ts';
import type { CheckResult, Concluded, GoneResult } from './conclude.types.ts';
import type { Evidence } from './evidence.types.ts';

interface NotOffered {
  readonly result: 'none';
  readonly reasons: readonly [];
}

export interface Unusable {
  readonly result: 'unusable';
  readonly reasons: readonly string[];
  readonly publicReasons: readonly string[];
}

export interface Usable<Result> {
  readonly result: Result;
  readonly exitCode: number;
  readonly output: string;
  readonly reasons: readonly [];
}

export type ScriptResult<Result> = NotOffered | Unusable | Usable<Result>;

export interface Finding extends Concluded {
  readonly evidence: Evidence;
  readonly check: ScriptResult<Exclude<CheckResult, 'unusable' | 'none'>>;
  readonly gone: ScriptResult<Exclude<GoneResult, 'unusable' | 'none'>>;
  readonly conclusion: Conclusion;
  readonly state: string;
  readonly commit: string;
}
