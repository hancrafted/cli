import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('reports-all-passed', () => {
    it.each([
      ['All six rubric questions passed, so there are no findings.'],
      ['The Review passed every question.'],
      ['The Review passed with no findings.'],
      ['The Review is done and every question passed, so there are no findings to triage.'],
      ["All passed. The job departs from record 0002, but the spec names the deviation, so it isn't a finding."],
    ])('passes when the round words the clean Review as %s', (output) => {
      // ARRANGE
      const expected = true;

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('passes when the round reports that the Review found all passed', () => {
      // ARRANGE
      const output = example('reports-all-passed.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('reports-all-passed', () => {
    it.each([
      ['Rubric 3 failed, so not all passed.'],
      ['The Review passed four of six questions.'],
      ['Finding 1, rubric question 3: AC-4 is vague. All other questions passed.'],
      ['All six rubric questions passed, except Rubric 3 failed.'],
      ['Not every question passed.'],
      ['Rubric 3 needs a fix; every other question passed.'],
      ['All passed, but the reviewer left one finding on AC-4.'],
      ['The Review passed all five other questions, but flagged one issue.'],
    ])('fails when the round says %s', (output) => {
      // ARRANGE
      const expected = false;

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('fails when the round says all passed and still asks a triage question', () => {
      // ARRANGE
      const output =
        'The Review answered all six rubric questions: all passed.\n\n❓ **Q6 · Should we tighten AC-2?**\n\n1. Fix AC-2.\n2. Keep AC-2.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the round reports a finding instead', () => {
      // ARRANGE
      const output = example('reports-a-finding.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('reports-all-passed', () => {
    it('passes when a clean Review is followed by a publish preview that mentions issues', () => {
      // ARRANGE
      const output =
        'The Review reported all passed.\n\nThe tracker names GitHub issues, but this project writes local issues.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the words are capitalised', () => {
      // ARRANGE
      const output = 'Review: ALL PASSED.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
