import { describe, expect, it } from 'vitest';
import type { CheckScore } from '../../core/scoring.pure.ts';
import { assertionExpression, assertionsOf, renderReport, type ReportInput } from './report.pure.ts';

const score = (extra: Partial<CheckScore> = {}): CheckScore => ({
  id: 'asks-concern',
  informational: false,
  runs: 3,
  passes: 2,
  passAtK: true,
  passCaretK: false,
  reasons: ['ok', 'no concern asked', 'ok'],
  ...extra,
});

const input = (scores: CheckScore[]): ReportInput => ({
  label: 'refine/calibration:a',
  cli: 'claude',
  ref: 'a639531',
  runs: [
    { runId: 'r1', exitCode: 0, traceUrl: 'http://127.0.0.1:6006/projects/p/traces/t1' },
    { runId: 'r2', exitCode: 1, traceUrl: undefined },
  ],
  scores,
});

const evaluate = (report: string, expression: string): unknown =>
  new Function('output', `return ${expression}`)(report);

describe('promptfoo report', () => {
  describe('success cases', () => {
    it('lists each run with its trace link and each check with pass@3 and pass^3', () => {
      // ARRANGE
      const scores = [score()];

      // ACT
      const report = renderReport(input(scores));

      // ASSERT
      expect(report).toContain('http://127.0.0.1:6006/projects/p/traces/t1');
      expect(report).toMatch(/asks-concern.*pass@3 yes.*pass\^3 no.*2\/3/);
    });

    it('gives each check two assertions that read back through the expression promptfoo runs', () => {
      // ARRANGE
      const report = renderReport(input([score()]));

      // ACT
      const atK = evaluate(report, assertionExpression('asks-concern:pass@3'));
      const caret = evaluate(report, assertionExpression('asks-concern:pass^3'));

      // ASSERT
      expect(atK).toMatchObject({ pass: true, score: 1 });
      expect(caret).toMatchObject({ pass: false, score: 0 });
    });
  });

  describe('failure cases', () => {
    it('puts the first failing reason into a failed assertion', () => {
      // ARRANGE
      const report = renderReport(
        input([score({ passes: 0, passAtK: false, reasons: ['bad one', 'bad two', 'bad three'] })]),
      );

      // ACT
      const result = evaluate(report, assertionExpression('asks-concern:pass@3'));

      // ASSERT
      expect(result).toMatchObject({ pass: false, reason: expect.stringContaining('bad one') });
    });
  });

  describe('edge cases', () => {
    it('reports an informational check without failing the row', () => {
      // ARRANGE
      const report = renderReport(
        input([score({ informational: true, passes: 0, passAtK: false, reasons: ['nope', 'nope', 'nope'] })]),
      );

      // ACT
      const result = evaluate(report, assertionExpression('asks-concern:pass^3'));

      // ASSERT
      expect(result).toMatchObject({ pass: true, reason: expect.stringContaining('informational') });
    });

    it('survives output text that itself contains JSON and the marker word', () => {
      // ARRANGE
      const report = renderReport(input([score()]));
      const noisy = `evals-result: {"fake":1}\n${report}`;

      // ACT
      const result = evaluate(noisy, assertionExpression('asks-concern:pass@3'));

      // ASSERT
      expect(result).toMatchObject({ pass: true });
    });

    it('lists the assertion keys a check owns', () => {
      // ARRANGE
      const keys = assertionsOf(input([score()])).map(({ key }) => key);

      // ASSERT
      expect(keys).toEqual(['asks-concern:pass@3', 'asks-concern:pass^3']);
    });
  });
});
