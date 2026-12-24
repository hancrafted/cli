import type { Comparison } from './comparison.types.ts';
import { isRecord } from './guards.pure.ts';
import { rowOutcome } from './row-outcome.pure.ts';
import type { Outcome, RunRow } from './run-rows.types.ts';

const MINIMUM_RUNS_PER_SIDE = 3;

interface Side {
  readonly provider: string;
  readonly rows: readonly RunRow[];
}

interface ComparedCase {
  readonly description: string;
  readonly withSkill: Side;
  readonly without: Side;
}

const cell = (text: string): string => text.replaceAll('|', '\\|');

const caseKey = (row: RunRow): string => row.caseId ?? row.description ?? '';

const descriptionOf = (row: RunRow): string => row.description ?? row.caseId ?? '';

type RunVerdict = 'error' | Outcome;

const runVerdict = (row: RunRow): RunVerdict => (row.errored === true ? 'error' : rowOutcome(row));

const verdictCell = (row: RunRow): string => runVerdict(row).replace('-', ' ');

function loadedNames(row: RunRow, skills: readonly string[]): string[] | undefined {
  const calls = row.metadata.skillCalls;
  if (!Array.isArray(calls)) return undefined;
  const loaded = calls.filter((call) => isRecord(call) && call.is_error !== true).map((call) => String(call.name));
  return skills.filter((skill) => loaded.includes(skill));
}

function loadedCell(row: RunRow, skills: readonly string[]): string {
  const names = loadedNames(row, skills);
  if (names === undefined) return 'unknown';
  if (names.length === 0) return 'no';
  return skills.length === 1 ? 'yes' : names.join(', ');
}

const sideOf = (rows: readonly RunRow[], provider: string): Side => ({
  provider,
  rows: rows.filter((row) => row.provider === provider),
});

function comparedCases(rows: readonly RunRow[], { principle, baseline }: Comparison): ComparedCase[] {
  const keys = [...new Set(rows.map(caseKey))];
  return keys.flatMap((key) => {
    const ofCase = rows.filter((row) => caseKey(row) === key);
    const [withSkill, without] = [sideOf(ofCase, principle), sideOf(ofCase, baseline)];
    if (withSkill.rows.length === 0 || without.rows.length === 0) return [];
    return [{ description: descriptionOf(withSkill.rows[0]), withSkill, without }];
  });
}

const count = ({ rows }: Side, wanted: RunVerdict): number => rows.filter((row) => runVerdict(row) === wanted).length;

const passes = (side: Side): boolean => count(side, 'pass') === side.rows.length;

const tallyCell = (side: Side): string => `${count(side, 'pass')}/${side.rows.length} passed`;

function uncompared({ withSkill, without }: ComparedCase): string | undefined {
  const sides = [withSkill, without];
  if (sides.some((side) => count(side, 'error') > 0)) return 'no comparison: a run errored';
  if (sides.some((side) => count(side, 'not-graded') > 0)) return 'no comparison: a run was not graded';
  if (sides.some(({ rows }) => rows.length < MINIMUM_RUNS_PER_SIDE)) {
    return `no comparison: fewer than ${MINIMUM_RUNS_PER_SIDE} runs on a side`;
  }
  return undefined;
}

const neverLoaded = ({ rows }: Side, skills: readonly string[]): boolean =>
  rows.every((row) => loadedNames(row, skills)?.length === 0);

function difference(compared: ComparedCase, name: string): string | undefined {
  const [withSkill, without] = [passes(compared.withSkill), passes(compared.without)];
  if (withSkill === without) return undefined;
  return withSkill ? `passes with ${name}, not without it` : `passes without ${name}, not with it`;
}

function shows(compared: ComparedCase, skills: readonly string[]): string {
  const name = skills.join(', ');
  const blocked = uncompared(compared);
  if (blocked !== undefined) return blocked;
  const differs = difference(compared, name);
  if (differs === undefined)
    return passes(compared.withSkill) ? 'no difference shown' : `fails with and without ${name}`;
  if (!neverLoaded(compared.withSkill, skills)) return differs;
  return `${differs}; ${name} was never loaded, so at most its description can have had an effect`;
}

function summary(cases: readonly ComparedCase[], rows: readonly RunRow[], comparison: Comparison): string[] {
  const name = comparison.skills.join(', ');
  const absent = [comparison.principle, comparison.baseline].filter((label) => sideOf(rows, label).rows.length === 0);
  if (cases.length === 0) {
    const reason = absent.length > 0 ? `\`${absent.join('`, `')}\` has no rows` : 'no case ran on both providers';
    return [`No comparison: ${reason} in this run, so nothing is claimed about the difference.`];
  }
  return [
    `| Case | With ${name} | Without ${name} | What it shows |`,
    '| --- | --- | --- | --- |',
    ...cases.map(
      (compared) =>
        `| ${cell(compared.description)} | ${tallyCell(compared.withSkill)} | ${tallyCell(compared.without)} | ${shows(compared, comparison.skills)} |`,
    ),
  ];
}

function runLines(rows: readonly RunRow[], { principle, baseline, skills }: Comparison): string[] {
  const paired = rows.filter((row) => row.provider === principle || row.provider === baseline);
  const ordered = [...new Set(paired.map(caseKey))].flatMap((key) =>
    [principle, baseline].flatMap((provider) =>
      sideOf(paired, provider)
        .rows.filter((row) => caseKey(row) === key)
        .map((row, index) => ({ row, run: index + 1 })),
    ),
  );
  return [
    `| Case | Provider | Run | Verdict | ${skills.join(', ')} loaded |`,
    '| --- | --- | --- | --- | --- |',
    ...ordered.map(
      ({ row, run }) =>
        `| ${cell(descriptionOf(row))} | ${cell(row.provider)} | ${run} | ${verdictCell(row)} | ${loadedCell(row, skills)} |`,
    ),
  ];
}

function section(rows: readonly RunRow[], comparison: Comparison): string[] {
  const { principle, baseline, skills } = comparison;
  return [
    `## With and without ${skills.join(', ')}`,
    '',
    `\`${principle}\` has it; \`${baseline}\` runs without it. A side passes a case when all of its runs pass.`,
    '',
    ...summary(comparedCases(rows, comparison), rows, comparison),
    '',
    'Each run:',
    '',
    ...runLines(rows, comparison),
    '',
  ];
}

export interface ComparedRows {
  readonly rows: readonly RunRow[];
  readonly comparisons: readonly Comparison[];
}

export const comparisonLines = (compared: ComparedRows = { rows: [], comparisons: [] }): string[] =>
  compared.comparisons.flatMap((comparison) => section(compared.rows, comparison));
