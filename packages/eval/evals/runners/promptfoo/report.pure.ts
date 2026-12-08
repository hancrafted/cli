import type { CheckScore } from '../../core/scoring.pure.ts';

const MARKER = 'evals-result: ';

export interface ReportRun {
  readonly runId: string;
  readonly exitCode: number;
  readonly traceUrl: string | undefined;
}

export interface ReportInput {
  readonly label: string;
  readonly cli: string;
  readonly ref: string;
  readonly runs: readonly ReportRun[];
  readonly scores: readonly CheckScore[];
}

export interface AssertionResult {
  readonly pass: boolean;
  readonly score: number;
  readonly reason: string;
}

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

function reasonOf(score: CheckScore): string {
  const prefix = score.informational ? 'informational, not counted: ' : '';
  return `${prefix}${score.passes}/${score.runs} runs passed; ${[...new Set(score.reasons)].join(' | ')}`;
}

function assertionFor(score: CheckScore, kind: 'pass@3' | 'pass^3'): AssertionResult {
  const pass = kind === 'pass@3' ? score.passAtK : score.passCaretK;
  return { pass: pass || score.informational, score: pass ? 1 : 0, reason: reasonOf(score) };
}

export function assertionsOf(input: ReportInput): { key: string; result: AssertionResult }[] {
  return input.scores.flatMap((score) =>
    (['pass@3', 'pass^3'] as const).map((kind) => ({ key: `${score.id}:${kind}`, result: assertionFor(score, kind) })),
  );
}

export const assertionExpression = (key: string): string =>
  `JSON.parse(output.slice(output.lastIndexOf(${JSON.stringify(MARKER)}) + ${MARKER.length}))[${JSON.stringify(key)}]`;

export function renderReport(input: ReportInput): string {
  const runs = input.runs.map(
    (run, index) => `run ${index + 1}: ${run.runId} exit ${run.exitCode} trace ${run.traceUrl ?? 'not found'}`,
  );
  const checks = input.scores.map(
    (score) =>
      `check ${score.id}${score.informational ? ' (informational)' : ''}: pass@3 ${yesNo(score.passAtK)}, pass^3 ${yesNo(score.passCaretK)} (${score.passes}/${score.runs})`,
  );
  const results = Object.fromEntries(assertionsOf(input).map(({ key, result }) => [key, result]));
  return [
    `${input.label} on ${input.cli} @ ${input.ref}`,
    ...runs,
    ...checks,
    `${MARKER}${JSON.stringify(results)}`,
  ].join('\n');
}
