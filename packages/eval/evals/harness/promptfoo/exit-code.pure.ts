import type { Comparison } from '../comparison.types.ts';
import type { RunRow } from '../run-rows.types.ts';

export const FAILED_TESTS_CODE = 100;

export interface FinishedRun {
  readonly code: number | null;
  readonly rows: readonly RunRow[] | undefined;
  readonly comparisons: readonly Comparison[];
}

const failsRun =
  (baselines: ReadonlySet<string>) =>
  (row: RunRow): boolean =>
    !row.success && (row.errored === true || !baselines.has(row.provider));

const onlyRowsFailed = (code: number | null, rows: readonly RunRow[]): boolean =>
  code === 0 || (code === FAILED_TESTS_CODE && rows.some((row) => !row.success));

const comparedBaselines = (rows: readonly RunRow[], comparisons: readonly Comparison[]): ReadonlySet<string> =>
  new Set(
    comparisons
      .filter(({ principle }) => rows.some(({ provider }) => provider === principle))
      .map(({ baseline }) => baseline),
  );

export function exitCodeOf({ code, rows, comparisons }: FinishedRun): 0 | 1 {
  if (comparisons.length === 0 || rows === undefined) return code === 0 ? 0 : 1;
  if (!onlyRowsFailed(code, rows)) return 1;
  return rows.some(failsRun(comparedBaselines(rows, comparisons))) ? 1 : 0;
}
