import { graderName as fileGraderName } from './grader-shape.pure.ts';
import type { AssertionRef, GraderResult, RunRow } from './run-rows.types.ts';

export interface Tally {
  readonly runs: number;
  readonly passed: number;
  readonly notGraded: number;
  readonly atLeastOne: boolean;
  readonly all: boolean;
}

export interface GraderTally extends Tally {
  readonly name: string;
}

export interface CaseReport extends Tally {
  readonly provider: string;
  readonly description: string;
  readonly graders: readonly GraderTally[];
}

type Outcome = 'pass' | 'fail' | 'not-graded';

interface Run {
  readonly provider: string;
  readonly caseId?: string;
  readonly description: string;
  readonly outcome: Outcome;
  readonly graders: ReadonlyMap<string, Outcome>;
}

const FILE_PREFIX = 'file://';

const tally = (outcomes: readonly Outcome[]): Tally => {
  const graded = outcomes.filter((outcome) => outcome !== 'not-graded');
  const passed = graded.filter((outcome) => outcome === 'pass').length;
  return {
    runs: graded.length,
    passed,
    notGraded: outcomes.length - graded.length,
    atLeastOne: passed > 0,
    all: graded.length > 0 && passed === graded.length,
  };
};

const VAR_REFERENCE = /^\{\{\s*(\w+)\s*\}\}$/;

const fileValue = (value: unknown, vars: Readonly<Record<string, unknown>>): string | undefined => {
  const named = typeof value === 'string' ? VAR_REFERENCE.exec(value)?.[1] : undefined;
  const resolved = named === undefined ? value : vars[named];
  return typeof resolved === 'string' && resolved.startsWith(FILE_PREFIX) ? resolved : undefined;
};

function graderName(assertion: AssertionRef | undefined, vars: Readonly<Record<string, unknown>>): string {
  if (assertion === undefined) return 'assertion';
  const { type, value, metric } = assertion;
  if (metric !== undefined) return metric;
  const file = fileValue(value, vars);
  if (file !== undefined) return fileGraderName(file);
  return type ?? 'assertion';
}

const outcomeOf = (grader: GraderResult): Outcome => {
  if (!grader.pass) return 'fail';
  return grader.notGraded ? 'not-graded' : 'pass';
};

const isInformational = (grader: GraderResult): boolean => grader.assertion?.weight === 0;

function gradersOf(row: RunRow & { readonly description: string }) {
  const graders = new Map<string, Outcome>();
  for (const grader of row.graders) {
    const name = graderName(grader.assertion, row.vars);
    if (graders.has(name))
      throw new Error(`two graders of case ${row.description} are both named ${name}; name each apart`);
    graders.set(name, outcomeOf(grader));
  }
  return graders;
}

function rowOutcome(row: RunRow): Outcome {
  if (!row.success) return 'fail';
  const weighted = row.graders.filter((grader) => !isInformational(grader));
  const counting = weighted.length > 0 ? weighted : row.graders;
  const allNotGraded = counting.length > 0 && counting.every((grader) => outcomeOf(grader) === 'not-graded');
  return allNotGraded ? 'not-graded' : 'pass';
}

function runOf(row: RunRow): Run | undefined {
  if (row.description === undefined) return undefined;
  const described = { ...row, description: row.description };
  return {
    provider: row.provider,
    caseId: row.caseId,
    description: row.description,
    outcome: rowOutcome(row),
    graders: gradersOf(described),
  };
}

function reportOf(runs: readonly Run[]): CaseReport {
  const [first] = runs;
  const names = [...new Set(runs.flatMap((run) => [...run.graders.keys()]))];
  return {
    provider: first?.provider ?? '',
    description: first?.description ?? '',
    ...tally(runs.map((run) => run.outcome)),
    graders: names.map((name) => ({
      name,
      ...tally(runs.flatMap((run) => run.graders.get(name) ?? [])),
    })),
  };
}

export function passReport(rows: readonly RunRow[]): CaseReport[] {
  const groups = new Map<string, Run[]>();
  for (const run of rows.map(runOf)) {
    if (run === undefined) continue;
    const key = JSON.stringify([run.provider, run.caseId ?? run.description]);
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  return [...groups.values()].map(reportOf);
}

const NOT_GRADED_CELL = 'not graded';

const verdicts = (entry: Tally): string => {
  const counts = `${entry.passed}/${entry.runs} | ${entry.notGraded}`;
  if (entry.runs === 0) return `${counts} | ${NOT_GRADED_CELL} | ${NOT_GRADED_CELL}`;
  return `${counts} | pass@${entry.runs} ${entry.atLeastOne ? 'yes' : 'no'} | pass^${entry.runs} ${entry.all ? 'yes' : 'no'}`;
};

const cell = (text: string): string => text.replaceAll('|', '\\|');

export function reportMarkdown(report: readonly CaseReport[]): string {
  if (report.length === 0) return '# Pass report\n\nno results in this run.\n';
  const rows = report.flatMap((entry) => [
    `| ${cell(entry.provider)} | ${cell(entry.description)} | (all graders) | ${verdicts(entry)} |`,
    ...entry.graders.map(
      (grader) =>
        `| ${cell(entry.provider)} | ${cell(entry.description)} | ${cell(grader.name)} | ${verdicts(grader)} |`,
    ),
  ]);
  return [
    '# Pass report',
    '',
    'pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.',
    '',
    '| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
