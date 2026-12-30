import type { Conclusion } from '../config/config.types.ts';
import type { CheckResult, Concluded, GoneResult } from './conclude.types.ts';
import type { Evidence } from './evidence.types.ts';

export interface ScriptResult<Result> {
  readonly result: Result;
  readonly exitCode?: number | null;
  readonly output?: string;
  readonly reasons: readonly string[];
}

export interface Finding extends Concluded {
  readonly evidence: Evidence;
  readonly check: ScriptResult<CheckResult>;
  readonly gone: ScriptResult<GoneResult>;
  readonly conclusion: Conclusion;
  readonly state: string;
  readonly commit: string;
}
