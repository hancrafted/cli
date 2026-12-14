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
    it.each([['Rubric 3 failed, so not all passed.'], ['The Review passed four of six questions.']])(
      'fails when the round says %s',
      (output) => {
        // ARRANGE
        const expected = false;

        // ACT
        const result = grade(output, {});

        // ASSERT
        expect(result.pass).toBe(expected);
      },
    );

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
