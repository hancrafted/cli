import type { Check, GradeResult } from './types.ts';

export type GradedRun = Readonly<Record<string, GradeResult>>;

export interface CheckScore {
  readonly id: string;
  readonly informational: boolean;
  readonly runs: number;
  readonly passes: number;
  readonly passAtK: boolean;
  readonly passCaretK: boolean;
  readonly reasons: readonly string[];
}

const missing: GradeResult = { pass: false, reason: 'no grade recorded' };

function scoreCheck(check: Check, runs: readonly GradedRun[]): CheckScore {
  const grades = runs.map((run) => run[check.id] ?? missing);
  const passes = grades.filter(({ pass }) => pass).length;
  return {
    id: check.id,
    informational: check.informational ?? false,
    runs: grades.length,
    passes,
    passAtK: passes >= 1,
    passCaretK: grades.length > 0 && passes === grades.length,
    reasons: grades.map(({ reason }) => reason),
  };
}

export function scoreCase(checks: readonly Check[], runs: readonly GradedRun[]): CheckScore[] {
  return checks.map((check) => scoreCheck(check, runs));
}
