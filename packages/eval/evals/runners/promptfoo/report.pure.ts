import type { CheckScore } from '../../core/scoring.pure.ts';

const MARKER = 'evals-result: ';

/** What a skipped check's assertion reason starts with; the scoring function leaves these out. */
export const SKIPPED_REASON_PREFIX = 'skipped, not counted: ';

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
  /** The configured run count, which names the metrics; the number of `runs` when absent. */
  readonly plannedRuns?: number;
  readonly scores: readonly CheckScore[];
}

export interface AssertionResult {
  readonly pass: boolean;
  readonly score: number;
  readonly reason: string;
}

/** The two metric names of a check, after the number of runs scored. */
export const metricKinds = (runs: number): readonly [string, string] => [`pass@${runs}`, `pass^${runs}`];

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

function reasonOf(score: CheckScore): string {
  const prefix = score.informational ? 'informational, not counted: ' : '';
  return `${prefix}${score.passes}/${score.runs} runs passed; ${[...new Set(score.reasons)].join(' | ')}`;
}

function assertionFor(score: CheckScore, atLeastOne: boolean): AssertionResult {
  if (score.skipped === true) {
    return { pass: true, score: 1, reason: `${SKIPPED_REASON_PREFIX}${[...new Set(score.reasons)].join(' | ')}` };
  }
  const pass = atLeastOne ? score.passAtK : score.passCaretK;
  return { pass: pass || score.informational, score: pass ? 1 : 0, reason: reasonOf(score) };
}

export function assertionsOf(input: ReportInput): { key: string; result: AssertionResult }[] {
  const [atLeastOne, always] = metricKinds(input.plannedRuns ?? input.runs.length);
  return input.scores.flatMap((score) => [
    { key: `${score.id}:${atLeastOne}`, result: assertionFor(score, true) },
    { key: `${score.id}:${always}`, result: assertionFor(score, false) },
  ]);
}

export const assertionExpression = (key: string): string =>
  `JSON.parse(output.slice(output.lastIndexOf(${JSON.stringify(MARKER)}) + ${MARKER.length}))[${JSON.stringify(key)}]`;

export function renderReport(input: ReportInput): string {
  const runs = input.runs.map(
    (run, index) => `run ${index + 1}: ${run.runId} exit ${run.exitCode} trace ${run.traceUrl ?? 'not found'}`,
  );
  const [atLeastOne, always] = metricKinds(input.plannedRuns ?? input.runs.length);
  const checks = input.scores.map((score) =>
    score.skipped === true
      ? `check ${score.id}: skipped, not observable (${[...new Set(score.reasons)].join(' | ')})`
      : `check ${score.id}${score.informational ? ' (informational)' : ''}: ${atLeastOne} ${yesNo(score.passAtK)}, ${always} ${yesNo(score.passCaretK)} (${score.passes}/${score.runs})`,
  );
  const results = Object.fromEntries(assertionsOf(input).map(({ key, result }) => [key, result]));
  return [
    `${input.label} on ${input.cli} @ ${input.ref}`,
    ...runs,
    ...checks,
    `${MARKER}${JSON.stringify(results)}`,
  ].join('\n');
}
