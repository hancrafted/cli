import { describe, expect, it } from 'vitest';

import type { Step, StepRun } from '../plan/plan.types.ts';
import { stepReport } from './step-report.pure.ts';

const step = (extra: Partial<Step> = {}): Step => ({
  name: 'archgate',
  command: 'archgate',
  args: [],
  lane: 'docs',
  ...extra,
});
const run = (code: number, output: string): StepRun => ({ code, output, milliseconds: 600, timeoutScale: 1 });

describe('success cases', () => {
  describe('stepReport', () => {
    it('prints a failed step with its output and then its failure hint', () => {
      // ARRANGE
      const failing = step({ failureHint: 'read the ADR' });
      // ACT
      const actual = stepReport(failing, run(1, '  x HTEST-002/test-body-aaa\n'));
      // ASSERT
      expect(actual).toBe('✖ archgate (0.6s)\n  x HTEST-002/test-body-aaa\nread the ADR');
    });

    it('prints a passed step on one line', () => {
      // ARRANGE
      const passing = step({ failureHint: 'read the ADR' });
      // ACT
      const actual = stepReport(passing, run(0, 'noise'));
      // ASSERT
      expect(actual).toBe('✔ archgate (0.6s)');
    });
  });
});

describe('failure cases', () => {
  describe('stepReport', () => {
    it('prints a failed step with no hint as its name and output alone', () => {
      // ARRANGE
      const failing = step();
      // ACT
      const actual = stepReport(failing, run(2, 'boom\n'));
      // ASSERT
      expect(actual).toBe('✖ archgate (0.6s)\nboom\n');
    });
  });
});

describe('edge cases', () => {
  describe('stepReport', () => {
    it('keeps a hint on its own line when the output has no trailing newline', () => {
      // ARRANGE
      const failing = step({ failureHint: 'read the ADR' });
      // ACT
      const actual = stepReport(failing, run(1, 'x'));
      // ASSERT
      expect(actual).toBe('✖ archgate (0.6s)\nx\nread the ADR');
    });
  });
});
