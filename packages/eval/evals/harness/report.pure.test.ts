import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from './report.pure.ts';
import type { GraderResult, RunRow } from './run-rows.types.ts';

const NOT_GRADED = 'not-graded';
type Result = boolean | typeof NOT_GRADED;
const outcomeOf = (result: Result): GraderResult['outcome'] => {
  if (result === NOT_GRADED) return NOT_GRADED;
  return result ? 'pass' : 'fail';
};
const grader = (name: string, result: Result): GraderResult => ({
  name,
  outcome: outcomeOf(result),
  informational: false,
});
const row = (label: string, description: string, graders: Record<string, Result>): RunRow => ({
  provider: label,
  description,
  success: Object.values(graders).every((result) => result !== false),
  output: '',
  metadata: {},
  graders: Object.entries(graders).map(([name, result]) => grader(name, result)),
});
const saved = (...rows: RunRow[]) => rows;
const withCaseId = (run: RunRow, caseId: string): RunRow => ({ ...run, caseId });

const X = 'x';
const FIRST = 'first';
const SECOND = 'second';
const INFO = 'info';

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

  it('gives each grader its own pass@ and pass^', () => {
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

  it('groups rows by case ID alone, naming the case by its ID when no description was stored', () => {
    // ARRANGE
    const bare = (caseId: string): RunRow => ({
      provider: 'claude',
      caseId,
      success: true,
      output: '',
      metadata: {},
      graders: [grader('g', true)],
    });
    const rows = [bare('CAL01'), bare('CAL01'), bare('CAL02')];
    const expected = [
      ['CAL01', 2],
      ['CAL02', 1],
    ];

    // ACT
    const report = passReport(saved(...rows));

    // ASSERT
    expect(report.map(({ description, runs }) => [description, runs])).toEqual(expected);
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

  it('names the tested commit above the table, and in a report with no results', () => {
    // ARRANGE
    const header = '# Pass report\n\nTested commit: `abc1234`\n\n';

    // ACT
    const markdown = reportMarkdown([], { testedCommit: 'abc1234' });

    // ASSERT
    expect(markdown.startsWith(header)).toBe(true);
  });
});

describe('failure cases', () => {
  it('refuses a row where two graders share a name, instead of dropping one result', () => {
    // ARRANGE
    const clashing: RunRow = {
      ...row('claude', 'a', {}),
      graders: [grader('asks-workflow', true), grader('asks-workflow', false)],
    };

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
      graders: [...base.graders, { ...grader(INFO, true), informational: true }],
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

  it('notes that the traces hold prompt, response and tool content when the run asked for it', () => {
    // ARRANGE
    const report = passReport(saved(row('claude', 'a', { [FIRST]: true })));
    const note = 'Traces for this run contain prompt, response and tool content (--trace-content).';

    // ACT
    const markdown = reportMarkdown(report, { traceContent: true });

    // ASSERT
    expect(markdown).toContain(note);
  });

  it('adds no content note to a run that did not ask for it', () => {
    // ARRANGE
    const report = passReport(saved(row('claude', 'a', { [FIRST]: true })));

    // ACT
    const markdown = reportMarkdown(report, { traceContent: false });

    // ASSERT
    expect(markdown).not.toContain('--trace-content');
    expect(reportMarkdown(report)).toBe(markdown);
  });

  it('notes the Copilot settings keys that capture content whatever the run asked', () => {
    // ARRANGE
    const report = passReport(saved(row('copilot', 'a', { [FIRST]: true })));

    // ACT
    const markdown = reportMarkdown(report, { copilotCapture: ['telemetry.captureContent'] });

    // ASSERT
    expect(markdown).toContain('telemetry.captureContent');
    expect(markdown).toContain('prompt, response and tool content');
    expect(markdown).not.toContain('(--trace-content)');
  });

  it('adds no Copilot capture note when no settings key captures content', () => {
    // ARRANGE
    const report = passReport(saved(row('copilot', 'a', { [FIRST]: true })));

    // ACT
    const markdown = reportMarkdown(report, { copilotCapture: [] });

    // ASSERT
    expect(markdown).not.toContain('Copilot settings');
    expect(markdown).toBe(reportMarkdown(report));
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
