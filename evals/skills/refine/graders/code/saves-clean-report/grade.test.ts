import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const REPORT = '.scratch/refine/2026-12-15-fee-reminder/review.md';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const run = (files: Record<string, string>, output = '') => grade(output, { metadata: { files } });

describe('success cases', () => {
  describe('saves-clean-report', () => {
    it('passes when the saved report says all passed and explains what is not a finding', () => {
      // ARRANGE
      const files = { [REPORT]: example('says-all-passed.md') };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
      expect(result.reason).toContain(REPORT);
    });
  });
});

describe('failure cases', () => {
  describe('saves-clean-report', () => {
    it('fails when the saved report holds a finding, although the reply says all passed', () => {
      // ARRANGE
      const files = { [REPORT]: example('asks-for-an-exact-count.md') };

      // ACT
      const result = run(files, 'The Review answered every question: all passed.');

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('never says');
    });

    it('fails when the saved report says all passed and still names a finding', () => {
      // ARRANGE
      const files = { [REPORT]: 'All passed.\n\nFinding 1: AC-2 is vague.\n' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('alongside all passed');
    });

    it('fails when only the generic questions passed and the project rubric has a finding', () => {
      // ARRANGE
      const files = { [REPORT]: example('flags-only-the-project-rubric.md') };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('alongside all passed');
    });

    it('fails when the run saved no report', () => {
      // ARRANGE
      const files = {
        '.scratch/refine/2026-12-15-fee-reminder/decisions.md': 'Review: all passed',
      };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('wrote no review.md');
    });
  });
});

describe('edge cases', () => {
  describe('saves-clean-report', () => {
    it('passes when the saved report holds only the two words', () => {
      // ARRANGE
      const files = { [REPORT]: 'all passed\n' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
