import type { IndexFinding } from './index-result.types.ts';

export interface CheckResult<TViolation = unknown> {
  summary: CheckSummary;
  files: readonly FileViolations<TViolation>[];
  ungovernedPaths?: readonly string[];
  indexes?: readonly IndexFinding[];
  uncheckedIndexes?: readonly string[];
}

export interface CheckPath {
  readonly path: string;
  readonly relative: string;
  readonly directory: boolean;
}

export interface CheckSummary {
  governedFiles: number;
  invalidFiles: number;
  totalViolations: number;
  checkedIndexes?: number;
  invalidIndexes?: number;
}

export interface FileViolations<TViolation = unknown> {
  path: string;
  modules: readonly ModuleViolations<TViolation>[];
}

export interface RuleFindings<TViolation = unknown> {
  ruleId: string;
  ruleIntent: string;
  violations: readonly TViolation[];
}

export interface ModuleViolations<TViolation = unknown> extends RuleFindings<TViolation> {
  module: string;
}

export interface ModuleCheck<TViolation = unknown> {
  governed: readonly string[];
  files: readonly ModuleFinding<TViolation>[];
}

export interface ModuleFinding<TViolation = unknown> extends RuleFindings<TViolation> {
  path: string;
}
