import type { CheckReport } from '@hancrafted/kernel';
import type { ScriptResult, Unusable, Usable } from './finding.types.ts';

const HOLDS = 10;

const DOES_NOT_HOLD = 20;

const FORBIDDEN =
  "the log of macOS shows something forbidden while the script ran, and the record on the Maintainer's machine says what";

interface Words<Result> {
  readonly holds: Result;
  readonly doesNotHold: Result;
}

const unusable = (reasons: readonly string[], publicReasons = reasons): Unusable => ({
  result: 'unusable',
  reasons,
  publicReasons,
});

export function resultOfReport<Result>(
  report: CheckReport,
  { holds, doesNotHold }: Words<Result>,
): Unusable | Usable<Result> {
  if (report.verdict === 'unusable') {
    const wasRefused = report.runs.some(({ refusals }) => refusals.length > 0);
    return unusable(report.reasons, wasRefused ? [FORBIDDEN] : report.reasons);
  }
  const { exitCode, runs } = report;
  const [, { output }] = runs;
  if (exitCode === HOLDS) return { result: holds, exitCode, output, reasons: [] };
  if (exitCode === DOES_NOT_HOLD) return { result: doesNotHold, exitCode, output, reasons: [] };
  return unusable([`the script ended with code ${exitCode}, and only ${HOLDS} and ${DOES_NOT_HOLD} are a result`]);
}

export const scriptResult = <Result>(report: CheckReport | undefined, words: Words<Result>): ScriptResult<Result> =>
  report === undefined ? { result: 'none', reasons: [] } : resultOfReport(report, words);
