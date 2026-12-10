import { isRecord } from './guards.pure.ts';

/** One grader's outcome across the runs of a case. */
export interface Tally {
  readonly runs: number;
  readonly passed: number;
  /** pass@N: some run passed. */
  readonly atLeastOne: boolean;
  /** pass^N: every run passed. */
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

interface Run {
  readonly provider: string;
  readonly description: string;
  readonly success: boolean;
  readonly graders: ReadonlyMap<string, boolean>;
}

const FILE_PREFIX = 'file://';

const tally = (passes: readonly boolean[]): Tally => {
  const passed = passes.filter(Boolean).length;
  return { runs: passes.length, passed, atLeastOne: passed > 0, all: passed === passes.length };
};

/** A grader file shows as its name without folder or extension; any other assertion shows as its type. */
function graderName(assertion: unknown): string {
  if (!isRecord(assertion)) return 'assertion';
  const { type, value } = assertion;
  if (typeof value === 'string' && value.startsWith(FILE_PREFIX)) {
    return (value.split('/').at(-1) ?? value).replace(/\.[^.]+$/, '');
  }
  return typeof type === 'string' ? type : 'assertion';
}

const gradersOf = (row: Record<string, unknown>): Map<string, boolean> => {
  const grading = isRecord(row.gradingResult) ? row.gradingResult : {};
  const components = Array.isArray(grading.componentResults) ? grading.componentResults : [];
  const byName = new Map<string, boolean>();
  for (const component of components) {
    if (isRecord(component)) byName.set(graderName(component.assertion), component.pass === true);
  }
  return byName;
};

/** The provider's label, or its id when it has none: two providers of one agent stay apart. */
function providerOf(row: Record<string, unknown>): string {
  const provider = isRecord(row.provider) ? row.provider : {};
  return String(provider.label ?? provider.id ?? 'provider');
}

function runOf(row: unknown): Run | undefined {
  if (!isRecord(row) || !isRecord(row.testCase)) return undefined;
  const description = row.testCase.description;
  if (typeof description !== 'string') return undefined;
  return { provider: providerOf(row), description, success: row.success === true, graders: gradersOf(row) };
}

function reportOf(runs: readonly Run[]): CaseReport {
  const [first] = runs;
  const names = [...new Set(runs.flatMap((run) => [...run.graders.keys()]))];
  return {
    provider: first?.provider ?? '',
    description: first?.description ?? '',
    ...tally(runs.map((run) => run.success)),
    graders: names.map((name) => ({
      name,
      ...tally(runs.flatMap((run) => (run.graders.has(name) ? [run.graders.get(name) === true] : []))),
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

const verdicts = (entry: Tally): string =>
  `${entry.passed}/${entry.runs} | pass@${entry.runs} ${entry.atLeastOne ? 'yes' : 'no'} | pass^${entry.runs} ${entry.all ? 'yes' : 'no'}`;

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
    'pass@N: some of the N runs pass. pass^N: all N pass; it says the behaviour is reliable.',
    '',
    '| Provider | Case | Grader | Runs passed | pass@N | pass^N |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
