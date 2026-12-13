import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from './report.pure.ts';

const NOT_GRADED = 'not-graded';
const component = (value: string, result: boolean | typeof NOT_GRADED) => ({
  pass: result !== false,
  ...(result === NOT_GRADED ? { metadata: { outcome: NOT_GRADED } } : {}),
  assertion: { type: 'javascript', value },
});
const row = (label: string, description: string, graders: Record<string, boolean | typeof NOT_GRADED>) => ({
  provider: { id: `agent:${label}`, label },
  testCase: { description },
  success: Object.values(graders).every((result) => result !== false),
  gradingResult: { componentResults: Object.entries(graders).map(([name, result]) => component(name, result)) },
});
const saved = (...rows: unknown[]) => ({ results: { results: rows } });

describe('passReport', () => {
  it('counts pass@3 as some run passing and pass^3 as every run passing, per case', () => {
    const report = passReport(
      saved(
        row('claude', 'a', { 'file://graders/code/x.ts': true }),
        row('claude', 'a', { 'file://graders/code/x.ts': false }),
        row('claude', 'a', { 'file://graders/code/x.ts': true }),
      ),
    );

    expect(report).toEqual([
      expect.objectContaining({
        provider: 'claude',
        description: 'a',
        runs: 3,
        passed: 2,
        atLeastOne: true,
        all: false,
      }),
    ]);
  });

  it('names a grader by its folder when its file is an entry, and by its stem otherwise', () => {
    const [entry] = passReport(
      saved(
        row('claude', 'a', {
          'file://graders/code/asks-workflow/grade.ts': true,
          'file://graders/code/lists-saved-answers/grade.ts': false,
          'file://graders/rubric/is-calm/rubric.md': true,
          'file://graders/code/unmoved.ts': true,
        }),
      ),
    );

    expect(entry.graders.map(({ name }) => name).sort()).toEqual([
      'asks-workflow',
      'is-calm',
      'lists-saved-answers',
      'unmoved',
    ]);
  });

  it('keeps a case that passes every run at pass^3, and one that never passes at neither', () => {
    const report = passReport(
      saved(
        row('claude', 'ok', { g: true }),
        row('claude', 'ok', { g: true }),
        row('claude', 'bad', { g: false }),
        row('claude', 'bad', { g: false }),
      ),
    );

    expect(report.map(({ description, atLeastOne, all }) => [description, atLeastOne, all])).toEqual([
      ['ok', true, true],
      ['bad', false, false],
    ]);
  });

  it('gives each assertion its own pass@ and pass^, named for the grader file', () => {
    const [entry] = passReport(
      saved(
        row('claude', 'a', { 'file://graders/code/first.ts': true, 'file://graders/code/second.ts': false }),
        row('claude', 'a', { 'file://graders/code/first.ts': true, 'file://graders/code/second.ts': true }),
      ),
    );

    expect(entry?.graders).toEqual([
      { name: 'first', runs: 2, passed: 2, notGraded: 0, atLeastOne: true, all: true },
      { name: 'second', runs: 2, passed: 1, notGraded: 0, atLeastOne: true, all: false },
    ]);
  });

  it('keeps providers apart by label, and falls back to the id when there is no label', () => {
    const unlabeled = { ...row('x', 'a', { g: true }), provider: { id: 'agent:copilot' } };

    const report = passReport(saved(row('claude', 'a', { g: true }), unlabeled));

    expect(report.map(({ provider }) => provider)).toEqual(['claude', 'agent:copilot']);
  });

  it('refuses a file that is not promptfoo output', () => {
    expect(() => passReport({ nope: true })).toThrow(/promptfoo/);
  });
});

const FIRST = 'file://graders/code/first.ts';
const SECOND = 'file://graders/code/second.ts';
const INFO = 'file://graders/code/info.ts';

describe('passReport with not graded runs', () => {
  it('fails a row where one grader fails and another is not graded', () => {
    const [entry] = passReport(saved(row('claude', 'a', { [FIRST]: false, [SECOND]: NOT_GRADED })));

    expect(entry).toMatchObject({ runs: 1, passed: 0, notGraded: 0, atLeastOne: false, all: false });
  });

  it('leaves a row whose every grader is not graded outside pass@N and pass^N', () => {
    const [entry] = passReport(
      saved(row('claude', 'a', { [FIRST]: NOT_GRADED, [SECOND]: NOT_GRADED }), row('claude', 'a', { [FIRST]: true })),
    );

    expect(entry).toMatchObject({ runs: 1, passed: 1, notGraded: 1, atLeastOne: true, all: true });
  });

  it('passes a row where one grader passes and another is not graded', () => {
    const [entry] = passReport(saved(row('claude', 'a', { [FIRST]: true, [SECOND]: NOT_GRADED })));

    expect(entry).toMatchObject({ runs: 1, passed: 1, notGraded: 0, all: true });
    expect(entry?.graders).toEqual([
      { name: 'first', runs: 1, passed: 1, notGraded: 0, atLeastOne: true, all: true },
      { name: 'second', runs: 0, passed: 0, notGraded: 1, atLeastOne: false, all: false },
    ]);
  });

  it('judges a row by its weighted graders: an informational pass does not grade a row of not graded ones', () => {
    const informational = { ...row('claude', 'a', { [FIRST]: NOT_GRADED, [INFO]: true }) };
    informational.gradingResult.componentResults[1] = {
      ...component(INFO, true),
      assertion: { type: 'javascript', value: INFO, weight: 0 },
    } as never;

    const [entry] = passReport(saved(informational));

    expect(entry).toMatchObject({ runs: 0, notGraded: 1, atLeastOne: false, all: false });
  });

  it('prints a case that was never graded as not graded, not as a pass', () => {
    const markdown = reportMarkdown(passReport(saved(row('claude', 'a', { [FIRST]: NOT_GRADED }))));

    expect(markdown).toContain('| claude | a | (all graders) | 0/0 | 1 | not graded | not graded |');
    expect(markdown).toContain('| claude | a | first | 0/0 | 1 | not graded | not graded |');
  });
});

describe('reportMarkdown', () => {
  it('prints one table row per case and one per grader, with both numbers', () => {
    const markdown = reportMarkdown(
      passReport(
        saved(
          row('claude', 'a', { 'file://graders/code/x.ts': true }),
          row('claude', 'a', { 'file://graders/code/x.ts': false }),
        ),
      ),
    );

    expect(markdown).toContain('| claude | a | (all graders) | 1/2 | 0 | pass@2 yes | pass^2 no |');
    expect(markdown).toContain('| claude | a | x | 1/2 | 0 | pass@2 yes | pass^2 no |');
  });

  it('says so when the run holds no rows', () => {
    expect(reportMarkdown([])).toContain('no results');
  });
});
