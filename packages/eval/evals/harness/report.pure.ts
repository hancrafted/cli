import { graderName as fileGraderName } from './grader-shape.pure.ts';
import { NOT_GRADED_OUTCOME } from './graders/verdict.pure.ts';
import { isRecord } from './guards.pure.ts';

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

const fileValue = (value: unknown, vars: Record<string, unknown>): string | undefined => {
  const named = typeof value === 'string' ? VAR_REFERENCE.exec(value)?.[1] : undefined;
  const resolved = named === undefined ? value : vars[named];
  return typeof resolved === 'string' && resolved.startsWith(FILE_PREFIX) ? resolved : undefined;
};

function graderName(assertion: unknown, vars: Record<string, unknown>): string {
  if (!isRecord(assertion)) return 'assertion';
  const { type, value, metric } = assertion;
  if (typeof metric === 'string') return metric;
  const file = fileValue(value, vars);
  if (file !== undefined) return fileGraderName(file);
  return typeof type === 'string' ? type : 'assertion';
}

const outcomeOf = (component: Record<string, unknown>): Outcome => {
  if (component.pass !== true) return 'fail';
  return isRecord(component.metadata) && component.metadata.outcome === NOT_GRADED_OUTCOME ? 'not-graded' : 'pass';
};

const isInformational = (component: Record<string, unknown>): boolean =>
  isRecord(component.assertion) && component.assertion.weight === 0;

const componentsOf = (row: Record<string, unknown>): Record<string, unknown>[] => {
  const grading = isRecord(row.gradingResult) ? row.gradingResult : {};
  const components = Array.isArray(grading.componentResults) ? grading.componentResults : [];
  return components.filter(isRecord);
};

function gradersOf(description: string, components: readonly Record<string, unknown>[], vars: Record<string, unknown>) {
  const graders = new Map<string, Outcome>();
  for (const component of components) {
    const name = graderName(component.assertion, vars);
    if (graders.has(name))
      throw new Error(`two graders of case ${description} are both named ${name}; name each apart`);
    graders.set(name, outcomeOf(component));
  }
  return graders;
}

function rowOutcome(row: Record<string, unknown>, components: readonly Record<string, unknown>[]): Outcome {
  if (row.success !== true) return 'fail';
  const weighted = components.filter((component) => !isInformational(component));
  const counting = weighted.length > 0 ? weighted : components;
  const allNotGraded = counting.length > 0 && counting.every((component) => outcomeOf(component) === 'not-graded');
  return allNotGraded ? 'not-graded' : 'pass';
}

function providerOf(row: Record<string, unknown>): string {
  const provider = isRecord(row.provider) ? row.provider : {};
  return String(provider.label ?? provider.id ?? 'provider');
}

function runOf(row: unknown): Run | undefined {
  if (!isRecord(row) || !isRecord(row.testCase)) return undefined;
  const description = row.testCase.description;
  if (typeof description !== 'string') return undefined;
  const components = componentsOf(row);
  const vars = isRecord(row.testCase.vars) ? row.testCase.vars : {};
  return {
    provider: providerOf(row),
    description,
    outcome: rowOutcome(row, components),
    graders: gradersOf(description, components, vars),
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

export function passReport(saved: unknown): CaseReport[] {
  const rows = isRecord(saved) && isRecord(saved.results) ? saved.results.results : undefined;
  if (!Array.isArray(rows)) throw new Error('not promptfoo output: no results.results list');
  const groups = new Map<string, Run[]>();
  for (const run of rows.map(runOf)) {
    if (run === undefined) continue;
    const key = JSON.stringify([run.provider, run.description]);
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
