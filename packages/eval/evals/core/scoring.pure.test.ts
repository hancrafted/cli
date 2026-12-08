import { describe, expect, it } from 'vitest';
import { scoreCase } from './scoring.pure.ts';
import type { Check, GradeResult } from './types.ts';

const pass: GradeResult = { pass: true, reason: 'ok' };
const fail: GradeResult = { pass: false, reason: 'no' };
const checkOf = (id: string, informational = false): Check => ({ id, informational, grader: () => pass });

describe('scoreCase', () => {
  describe('success cases', () => {
    it('passes pass@3 and pass^3 when all three runs pass', () => {
      // ARRANGE
      const runs = [{ a: pass }, { a: pass }, { a: pass }];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ id: 'a', passes: 3, runs: 3, passAtK: true, passCaretK: true });
    });

    it('passes pass@3 but not pass^3 when one run passes', () => {
      // ARRANGE
      const runs = [{ a: fail }, { a: pass }, { a: fail }];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ passes: 1, passAtK: true, passCaretK: false });
    });
  });

  describe('failure cases', () => {
    it('fails both when no run passes and keeps each reason', () => {
      // ARRANGE
      const runs = [{ a: fail }, { a: fail }];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ passes: 0, passAtK: false, passCaretK: false, reasons: ['no', 'no'] });
    });

    it('scores each check on its own', () => {
      // ARRANGE
      const runs = [{ a: pass, b: fail }];

      // ACT
      const scores = scoreCase([checkOf('a'), checkOf('b')], runs);

      // ASSERT
      expect(scores.map(({ id, passCaretK }) => [id, passCaretK])).toEqual([
        ['a', true],
        ['b', false],
      ]);
    });
  });

  describe('edge cases', () => {
    it('fails pass^3 with no runs, since nothing was shown to pass', () => {
      // ARRANGE
      const runs: Record<string, GradeResult>[] = [];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ runs: 0, passAtK: false, passCaretK: false });
    });

    it('carries the informational flag so a report can keep it out of the verdict', () => {
      // ARRANGE
      const runs = [{ a: fail }];

      // ACT
      const [score] = scoreCase([checkOf('a', true)], runs);

      // ASSERT
      expect(score.informational).toBe(true);
    });
  });
});

describe('scoreCase with skipped grades', () => {
  describe('edge cases', () => {
    const skipped: GradeResult = { pass: true, skipped: true, reason: 'not observable on copilot' };

    it('leaves skipped runs out of the counts and marks a fully skipped check', () => {
      // ARRANGE
      const runs = [{ a: skipped }, { a: skipped }];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ skipped: true, runs: 0, passes: 0 });
      expect(score.reasons).toEqual(['not observable on copilot', 'not observable on copilot']);
    });

    it('scores the other runs of a check normally', () => {
      // ARRANGE
      const runs = [{ a: skipped }, { a: fail }];

      // ACT
      const [score] = scoreCase([checkOf('a')], runs);

      // ASSERT
      expect(score).toMatchObject({ skipped: false, runs: 1, passes: 0, passAtK: false });
    });
  });
});
