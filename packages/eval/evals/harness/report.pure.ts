import { NOT_GRADED_OUTCOME } from './graders/verdict.pure.ts';
import { isRecord } from './guards.pure.ts';

/** One grader's outcome across the runs of a case; `runs` counts the graded ones, and a run that was not graded sits in `notGraded`, outside pass@N and pass^N. */
export interface Tally {
  readonly runs: number;
  readonly passed: number;
  readonly notGraded: number;
  /** pass@N: some graded run passed. */
  readonly atLeastOne: boolean;
  /** pass^N: every graded run passed, and at least one was graded. */
  readonly all: boolean;
}

export interface GraderTally extends Tally {
  readonly name: string;
}

/** One case under one provider: the runs promptfoo repeated, scored overall and by grader. */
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

const ENTRY_STEMS: ReadonlySet<string> = new Set(['grade', 'rubric', 'instructions']);

const fileGraderName = (path: string): string => {
  const parts = path.split('/');
  const stem = (parts.at(-1) ?? path).replace(/\.[^.]+$/, '');
  return ENTRY_STEMS.has(stem) ? (parts.at(-2) ?? stem) : stem;
};

/** A grader file shows as its stem, or as its folder when the file is an entry; any other assertion shows as its type. */
function graderName(assertion: unknown): string {
  if (!isRecord(assertion)) return 'assertion';
  const { type, value } = assertion;
  if (typeof value === 'string' && value.startsWith(FILE_PREFIX)) return fileGraderName(value);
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

const gradersOf = (components: readonly Record<string, unknown>[]): Map<string, Outcome> =>
  new Map(components.map((component) => [graderName(component.assertion), outcomeOf(component)]));

/** A failing row fails; otherwise a row is not graded when every grader that counts toward it is. A weight-0 grader only informs. */
function rowOutcome(row: Record<string, unknown>, components: readonly Record<string, unknown>[]): Outcome {
  if (row.success !== true) return 'fail';
  const weighted = components.filter((component) => !isInformational(component));
  const counting = weighted.length > 0 ? weighted : components;
  const allNotGraded = counting.length > 0 && counting.every((component) => outcomeOf(component) === 'not-graded');
  return allNotGraded ? 'not-graded' : 'pass';
}

/** The provider's label, or its id when it has none: two providers of one agent stay apart. */
function providerOf(row: Record<string, unknown>): string {
  const provider = isRecord(row.provider) ? row.provider : {};
  return String(provider.label ?? provider.id ?? 'provider');
}

function runOf(row: unknown): Run | undefined {
  if (!isRecord(row) || !isRecord(row.testCase)) return undefined;
  const description = row.testCase.description;
  if (typeof description !== 'string') return undefined;
  const components = componentsOf(row);
  return {
    provider: providerOf(row),
    description,
    outcome: rowOutcome(row, components),
    graders: gradersOf(components),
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

/** Groups the rows of a run's `promptfoo.json` by provider label and case description, in the order promptfoo wrote them. */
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

/** The report as a Markdown table: one row per case, then one per grader of the case. */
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
