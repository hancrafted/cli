import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from './report.pure.ts';
import type { GraderResult, RunRow } from './run-rows.types.ts';

const NOT_GRADED = 'not-graded';
type Result = boolean | typeof NOT_GRADED;
const grader = (value: string, result: Result): GraderResult => ({
  assertion: { type: 'javascript', value },
  pass: result !== false,
  notGraded: result === NOT_GRADED,
});
const row = (label: string, description: string, graders: Record<string, Result>): RunRow => ({
  provider: label,
  description,
  prompt: 'p',
  vars: {},
  success: Object.values(graders).every((result) => result !== false),
  output: '',
  metadata: {},
  graders: Object.entries(graders).map(([name, result]) => grader(name, result)),
});
const saved = (...rows: RunRow[]) => rows;
const withCaseId = (run: RunRow, caseId: string): RunRow => ({ ...run, caseId });

const X = 'file://graders/code/x.ts';
const FIRST = 'file://graders/code/first.ts';
const SECOND = 'file://graders/code/second.ts';
const INFO = 'file://graders/code/info.ts';
const RUBRIC = 'file:///checkout/evals/skills/refine/graders/llm-judge/asks-update/rubric.md';

describe('success cases', () => {
  it('counts pass@N as some run passing and pass^N as every run passing, per case', () => {
    // ARRANGE
    const rows = [
      row('claude', 'a', { [X]: true }),
      row('claude', 'a', { [X]: false }),
      row('claude', 'a', { [X]: true }),
    ];
    const expected = {
      provider: 'claude',
      description: 'a',
      runs: rows.length,
      passed: 2,
      atLeastOne: true,
      all: false,
    };

    // ACT
    const report = passReport(saved(...rows));

    // ASSERT
    expect(report).toEqual([expect.objectContaining(expected)]);
  });

  it('keeps a case that passes every run at pass^N, and one that never passes at neither', () => {
    // ARRANGE
    const rows = [
      row('claude', 'ok', { g: true }),
      row('claude', 'ok', { g: true }),
      row('claude', 'bad', { g: false }),
      row('claude', 'bad', { g: false }),
    ];
    const expected = [
      ['ok', true, true],
      ['bad', false, false],
    ];

    // ACT
    const report = passReport(saved(...rows));

    // ASSERT
    expect(report.map(({ description, atLeastOne, all }) => [description, atLeastOne, all])).toEqual(expected);
  });

  it('gives each assertion its own pass@ and pass^, named for the grader file', () => {
    // ARRANGE
    const rows = [
      row('claude', 'a', { [FIRST]: true, [SECOND]: false }),
      row('claude', 'a', { [FIRST]: true, [SECOND]: true }),
    ];
    const runs = rows.length;
    const expected = [
      { name: 'first', runs, passed: runs, notGraded: 0, atLeastOne: true, all: true },
      { name: 'second', runs, passed: 1, notGraded: 0, atLeastOne: true, all: false },
    ];

    // ACT
    const [entry] = passReport(saved(...rows));

    // ASSERT
    expect(entry?.graders).toEqual(expected);
  });

  it('names a grader by its folder when its file is an entry, and by its stem otherwise', () => {
    // ARRANGE
    const graders = {
      'file://graders/code/asks-workflow/grade.ts': true,
      'file://graders/code/lists-saved-answers/grade.ts': false,
      'file://graders/llm-judge/is-calm/rubric.md': true,
      'file://graders/code/unmoved.ts': true,
    };
    const expected = ['asks-workflow', 'is-calm', 'lists-saved-answers', 'unmoved'];

    // ACT
    const [entry] = passReport(saved(row('claude', 'a', graders)));

    // ASSERT
    expect(entry?.graders.map(({ name }) => name).sort()).toEqual(expected);
  });

  it('names an llm-rubric grader by the folder of the rubric its var points at, or by its metric', () => {
    // ARRANGE
    const judged = (assertion: GraderResult['assertion'], rubric: string): RunRow => ({
      ...row('claude', 'a', {}),
      vars: { rubric },
      graders: [{ assertion, pass: true, notGraded: false }],
    });
    const rows = [
      judged({ type: 'llm-rubric', value: '{{rubric}}' }, RUBRIC),
      judged({ type: 'llm-rubric', value: 'The round is calm.', metric: 'is-calm' }, RUBRIC),
    ];
    const expected = ['asks-update', 'is-calm'];

    // ACT
    const names = rows.flatMap((judgedRow) =>
      passReport(saved(judgedRow)).flatMap(({ graders }) => graders.map(({ name }) => name)),
    );

    // ASSERT
    expect(names).toEqual(expected);
  });

  it('keeps providers apart, and groups a case by its ID when its description is renamed', () => {
    // ARRANGE
    const rows = [
      withCaseId(row('claude', 'CAL01 · old title', { g: true }), 'CAL01'),
      withCaseId(row('claude', 'CAL01 · new title', { g: false }), 'CAL01'),
      withCaseId(row('copilot', 'CAL01 · old title', { g: true }), 'CAL01'),
    ];
    const expected = [
      ['claude', 2],
      ['copilot', 1],
    ];

    // ACT
    const report = passReport(saved(...rows));

    // ASSERT
    expect(report.map(({ provider, runs }) => [provider, runs])).toEqual(expected);
  });

  it('passes a row where one grader passes and another is not graded', () => {
    // ARRANGE
    const graded = row('claude', 'a', { [FIRST]: true, [SECOND]: NOT_GRADED });
    const expected = [
      { name: 'first', runs: 1, passed: 1, notGraded: 0, atLeastOne: true, all: true },
      { name: 'second', runs: 0, passed: 0, notGraded: 1, atLeastOne: false, all: false },
    ];

    // ACT
    const [entry] = passReport(saved(graded));

    // ASSERT
    expect(entry).toMatchObject({ runs: 1, passed: 1, notGraded: 0, all: true });
    expect(entry?.graders).toEqual(expected);
  });

  it('prints one table row per case and one per grader, with both numbers', () => {
    // ARRANGE
    const report = passReport(saved(row('claude', 'a', { [X]: true }), row('claude', 'a', { [X]: false })));
    const caseRow = '| claude | a | (all graders) | 1/2 | 0 | pass@2 yes | pass^2 no |';
    const graderRow = '| claude | a | x | 1/2 | 0 | pass@2 yes | pass^2 no |';

    // ACT
    const markdown = reportMarkdown(report);

    // ASSERT
    expect(markdown).toContain(caseRow);
    expect(markdown).toContain(graderRow);
  });
});

describe('failure cases', () => {
  it('refuses a row where two graders share a name, instead of dropping one result', () => {
    // ARRANGE
    const clashing = row('claude', 'a', {
      'file://graders/code/asks-workflow/grade.ts': true,
      'file://../../harness/graders/code/asks-workflow/grade.ts': false,
    });

    // ACT
    const read = () => passReport(saved(clashing));

    // ASSERT
    expect(read).toThrow(/two graders of case a are both named asks-workflow/);
  });

  it('fails a row where one grader fails and another is not graded', () => {
    // ARRANGE
    const failing = row('claude', 'a', { [FIRST]: false, [SECOND]: NOT_GRADED });

    // ACT
    const [entry] = passReport(saved(failing));

    // ASSERT
    expect(entry).toMatchObject({ runs: 1, passed: 0, notGraded: 0, atLeastOne: false, all: false });
  });
});

describe('edge cases', () => {
  it('leaves a row whose every grader is not graded outside pass@N and pass^N', () => {
    // ARRANGE
    const rows = [
      row('claude', 'a', { [FIRST]: NOT_GRADED, [SECOND]: NOT_GRADED }),
      row('claude', 'a', { [FIRST]: true }),
    ];

    // ACT
    const [entry] = passReport(saved(...rows));

    // ASSERT
    expect(entry).toMatchObject({ runs: 1, passed: 1, notGraded: 1, atLeastOne: true, all: true });
  });

  it('judges a row by its weighted graders: an informational pass does not grade a row of not graded ones', () => {
    // ARRANGE
    const base = row('claude', 'a', { [FIRST]: NOT_GRADED });
    const informational = {
      ...base,
      graders: [...base.graders, { ...grader(INFO, true), assertion: { type: 'javascript', value: INFO, weight: 0 } }],
    };

    // ACT
    const [entry] = passReport(saved(informational));

    // ASSERT
    expect(entry).toMatchObject({ runs: 0, notGraded: 1, atLeastOne: false, all: false });
  });

  it('prints a case that was never graded as not graded, not as a pass', () => {
    // ARRANGE
    const report = passReport(saved(row('claude', 'a', { [FIRST]: NOT_GRADED })));
    const caseRow = '| claude | a | (all graders) | 0/0 | 1 | not graded | not graded |';
    const graderRow = '| claude | a | first | 0/0 | 1 | not graded | not graded |';

    // ACT
    const markdown = reportMarkdown(report);

    // ASSERT
    expect(markdown).toContain(caseRow);
    expect(markdown).toContain(graderRow);
  });

  it('says so when the run holds no rows', () => {
    // ARRANGE
    const empty: never[] = [];

    // ACT
    const markdown = reportMarkdown(empty);

    // ASSERT
    expect(markdown).toContain('no results');
  });
});
