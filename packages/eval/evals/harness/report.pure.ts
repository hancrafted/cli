import { comparisonLines, type ComparedRows } from './comparison-report.pure.ts';
import { captureNote } from './copilot-capture.pure.ts';
import type { CliChoice } from './promptfoo/variant.types.ts';
import { cliLine } from './promptfoo/variants.pure.ts';
import type { Outcome, RunRow } from './run-rows.types.ts';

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

interface Run {
  readonly provider: string;
  readonly caseId?: string;
  readonly description: string;
  readonly outcome: Outcome;
  readonly graders: ReadonlyMap<string, Outcome>;
}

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

function gradersOf(label: string, row: RunRow) {
  const graders = new Map<string, Outcome>();
  for (const { name, outcome } of row.graders) {
    if (graders.has(name)) throw new Error(`two graders of case ${label} are both named ${name}; name each apart`);
    graders.set(name, outcome);
  }
  return graders;
}

function rowOutcome(row: RunRow): Outcome {
  if (!row.success) return 'fail';
  const weighted = row.graders.filter((grader) => !grader.informational);
  const counting = weighted.length > 0 ? weighted : row.graders;
  const allNotGraded = counting.length > 0 && counting.every((grader) => grader.outcome === 'not-graded');
  return allNotGraded ? 'not-graded' : 'pass';
}

function runOf(row: RunRow): Run | undefined {
  const label = row.description ?? row.caseId;
  if (label === undefined) return undefined;
  return {
    provider: row.provider,
    caseId: row.caseId,
    description: label,
    outcome: rowOutcome(row),
    graders: gradersOf(label, row),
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
    const identity = run.caseId === undefined ? ['description', run.description] : ['id', run.caseId];
    const key = JSON.stringify([run.provider, identity]);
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

export interface ReportOptions {
  readonly testedCommit?: string;
  readonly agents?: readonly CliChoice[];
  readonly judges?: readonly CliChoice[];
  readonly comparison?: ComparedRows;
  readonly traceContent?: boolean;
  readonly copilotCapture?: readonly string[];
}

const TRACE_CONTENT_NOTE = 'Traces for this run contain prompt, response and tool content (--trace-content).';

function headerOf({ testedCommit, agents = [], judges = [] }: ReportOptions): string[] {
  const lines = [
    testedCommit === undefined ? undefined : `Tested commit: \`${testedCommit}\``,
    cliLine('Agent', agents),
    cliLine('Judge', judges),
  ];
  return ['# Pass report', '', ...lines.flatMap((line) => (line === undefined ? [] : [line, '']))];
}

export function reportMarkdown(report: readonly CaseReport[], options: ReportOptions = {}): string {
  if (report.length === 0) return [...headerOf(options), 'no results in this run.', ''].join('\n');
  const rows = report.flatMap((entry) => [
    `| ${cell(entry.provider)} | ${cell(entry.description)} | (all graders) | ${verdicts(entry)} |`,
    ...entry.graders.map(
      (grader) =>
        `| ${cell(entry.provider)} | ${cell(entry.description)} | ${cell(grader.name)} | ${verdicts(grader)} |`,
    ),
  ]);
  return [
    ...headerOf(options),
    'pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.',
    '',
    '| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    ...comparisonLines(options.comparison),
    ...(options.traceContent === true ? [TRACE_CONTENT_NOTE, ''] : []),
    ...((options.copilotCapture ?? []).length > 0 ? [captureNote(options.copilotCapture ?? []), ''] : []),
  ].join('\n');
}
