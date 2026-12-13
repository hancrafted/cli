import type { OverBudget } from './budget.types.ts';
import { relative, sep } from 'node:path';

import { isRecord, parseJson } from '../lib/json.pure.ts';
import type { VitestJsonReport } from '../plan/plan.types.ts';

const isAssertion = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.fullName === 'string' &&
  (value.duration === undefined || value.duration === null || typeof value.duration === 'number');

const isFileResult = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  Array.isArray(value.assertionResults) &&
  value.assertionResults.every(isAssertion);

export function parseVitestReport(text: string): VitestJsonReport | undefined {
  const parsed = parseJson(text);
  if (!isRecord(parsed) || !Array.isArray(parsed.testResults) || !parsed.testResults.every(isFileResult))
    return undefined;
  return { testResults: parsed.testResults };
}

export function overBudget(report: VitestJsonReport, budgetMilliseconds: number, root: string): OverBudget[] {
  return report.testResults
    .flatMap((result) =>
      result.assertionResults.map((test) => ({
        file: relative(root, result.name).split(sep).join('/'),
        test: test.fullName,
        milliseconds: test.duration ?? 0,
      })),
    )
    .filter((test) => test.milliseconds > budgetMilliseconds)
    .sort((a, b) => b.milliseconds - a.milliseconds);
}

export function scaledBudget(budgetMilliseconds: number, timeoutScale: number): number {
  return Math.round(budgetMilliseconds * timeoutScale);
}

export function budgetReport(over: readonly OverBudget[], budgetMilliseconds: number, timeoutScale: number): string[] {
  if (over.length === 0) return [];
  const count = over.length === 1 ? '1 fast test' : `${over.length} fast tests`;
  const lines = over.map((test) => `  ${(test.milliseconds / 1000).toFixed(1)} s  ${test.file} > ${test.test}`);
  const stretched = timeoutScale > 1 ? ` (stretched by ${Number(timeoutScale.toFixed(1))} for load)` : '';
  return [
    `! ${count} ran past the ${budgetMilliseconds / 1000} s budget${stretched} (move it to a *.slow.test.ts or speed it up):`,
    ...lines,
  ];
}
