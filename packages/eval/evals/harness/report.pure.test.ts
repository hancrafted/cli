import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from './report.pure.ts';

const component = (value: string, pass: boolean) => ({ pass, assertion: { type: 'javascript', value } });
const row = (label: string, description: string, graders: Record<string, boolean>) => ({
  provider: { id: `agent:${label}`, label },
  testCase: { description },
  success: Object.values(graders).every(Boolean),
  gradingResult: { componentResults: Object.entries(graders).map(([name, pass]) => component(name, pass)) },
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
      { name: 'first', runs: 2, passed: 2, atLeastOne: true, all: true },
      { name: 'second', runs: 2, passed: 1, atLeastOne: true, all: false },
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

    expect(markdown).toContain('| claude | a | (all graders) | 1/2 | pass@2 yes | pass^2 no |');
    expect(markdown).toContain('| claude | a | x | 1/2 | pass@2 yes | pass^2 no |');
  });

  it('says so when the run holds no rows', () => {
    expect(reportMarkdown([])).toContain('no results');
  });
});
