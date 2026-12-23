import { describe, expect, it } from 'vitest';
import { comparisonLines } from './comparison-report.pure.ts';
import { passReport } from './report.pure.ts';
import type { RunRow } from './run-rows.types.ts';

const comparisons = [{ principle: 'with', baseline: 'without', skills: ['one'] }];

const row = (provider: string, success: boolean, rest: Partial<RunRow> = {}): RunRow => ({
  provider,
  description: 'a case',
  success,
  output: '',
  metadata: { skillCalls: provider === 'with' ? [{ name: 'one' }] : [] },
  graders: [],
  ...rest,
});

const thrice = (each: RunRow): RunRow[] => [each, each, each];

const linesFor = (...rows: RunRow[]): string[] => comparisonLines({ rows, comparisons });
const summaryLine = (lines: readonly string[]): string => lines.find((line) => line.startsWith('| a case | ')) ?? '';

describe('success cases', () => {
  it.each([
    [true, true, 'no difference shown'],
    [true, false, 'passes with one, not without it'],
    [false, true, 'passes without one, not with it'],
    [false, false, 'fails with and without one'],
  ])('reads with=%s without=%s as "%s"', (withSkill, without, shows) => {
    // ARRANGE
    const rows = [...thrice(row('with', withSkill)), ...thrice(row('without', without))];

    // ACT
    const line = summaryLine(linesFor(...rows));

    // ASSERT
    expect(line.endsWith(`| ${shows} |`)).toBe(true);
  });
});

describe('failure cases', () => {
  it('counts a load that reports failure as not loaded, and a run without the record as unknown', () => {
    // ARRANGE
    const failed = row('with', false, { metadata: { skillCalls: [{ name: 'one', is_error: true }] } });
    const silent = row('without', false, { metadata: {}, errored: true });
    const expected = ['| a case | with | 1 | fail | no |', '| a case | without | 1 | error | unknown |'];

    // ACT
    const lines = linesFor(failed, silent);

    // ASSERT
    expect(lines).toEqual(expect.arrayContaining(expected));
  });
});

describe('edge cases', () => {
  it.each([
    [2, 3],
    [3, 2],
  ])('claims no comparison for %i runs with and %i without, and says why', (withSkill, without) => {
    // ARRANGE
    const rows = [...thrice(row('with', true)).slice(0, withSkill), ...thrice(row('without', false)).slice(0, without)];

    // ACT
    const line = summaryLine(linesFor(...rows));

    // ASSERT
    expect(line.endsWith('| no comparison: fewer than 3 runs on a side |')).toBe(true);
  });

  it('does not claim the principle was never loaded when the runs do not record loads', () => {
    // ARRANGE
    const rows = [...thrice(row('with', true, { metadata: {} })), ...thrice(row('without', false))];

    // ACT
    const line = summaryLine(linesFor(...rows));

    // ASSERT
    expect(line.endsWith('| passes with one, not without it |')).toBe(true);
  });

  it('claims no comparison for a case a grader could not grade', () => {
    // ARRANGE
    const graders = [{ name: 'g', outcome: 'not-graded' as const, informational: false }];
    const rows = [row('with', true, { graders }), row('without', true, { graders })];

    // ACT
    const line = summaryLine(linesFor(...rows));

    // ASSERT
    expect(line.endsWith('| no comparison: a run was not graded |')).toBe(true);
  });

  it('claims no comparison for a run only an informational grader could grade, as the pass table reads it', () => {
    // ARRANGE
    const graders = [
      { name: 'g', outcome: 'not-graded' as const, informational: false },
      { name: 'note', outcome: 'pass' as const, informational: true },
    ];
    const rows = [row('with', true, { graders }), row('without', true, { graders })];
    const notGraded = [0, 1];

    // ACT
    const line = summaryLine(linesFor(...rows));
    const tallies = passReport(rows).map(({ runs, notGraded: count }) => [runs, count]);

    // ASSERT
    expect(line.endsWith('| no comparison: a run was not graded |')).toBe(true);
    expect(tallies).toEqual([notGraded, notGraded]);
  });

  it('claims no comparison when no case ran on both providers', () => {
    // ARRANGE
    const statement =
      'No comparison: no case ran on both providers in this run, so nothing is claimed about the difference.';

    // ACT
    const lines = linesFor(row('with', true), row('without', true, { description: 'another case' }));

    // ASSERT
    expect(lines).toContain(statement);
  });

  it('writes nothing for a run without a comparison', () => {
    // ARRANGE
    const compared = { rows: [row('with', true)], comparisons: [] };

    // ACT
    const lines = comparisonLines(compared);

    // ASSERT
    expect(lines).toEqual([]);
  });
});
