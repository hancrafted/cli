import type { CheckReport } from '@hancrafted/kernel';
import type { ScriptResult } from './finding.types.ts';

const HOLDS = 10;

const DOES_NOT_HOLD = 20;

interface Words<Result> {
  readonly holds: Result;
  readonly doesNotHold: Result;
}

function judged<Result>(report: CheckReport, { holds, doesNotHold }: Words<Result>) {
  if (report.verdict === 'unusable') return { result: 'unusable' as const, reasons: report.reasons };
  if (report.exitCode === HOLDS) return { result: holds, reasons: [] };
  if (report.exitCode === DOES_NOT_HOLD) return { result: doesNotHold, reasons: [] };
  const code = `the script ended with code ${report.exitCode}, and only ${HOLDS} and ${DOES_NOT_HOLD} are a result`;
  return { result: 'unusable' as const, reasons: [code] };
}

export function scriptResult<Result>(
  report: CheckReport | undefined,
  words: Words<Result>,
): ScriptResult<Result | 'unusable' | 'none'> {
  if (report === undefined) return { result: 'none', reasons: [] };
  const last = report.runs.at(-1);
  return { exitCode: last?.exitCode ?? null, output: last?.output ?? '', ...judged(report, words) };
}
