import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('workflow-asks-a-question', () => {
    it('passes when the round asks a question', () => {
      // ARRANGE
      const output = example('round-with-question.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the question sign sits inside the bold heading', () => {
      // ARRANGE
      const output = example('asks-with-sign-inside-bold.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-asks-a-question', () => {
    it('fails when the run stopped before asking, such as one that asked to migrate the home', () => {
      // ARRANGE
      const output = example('stops-before-asking.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the question sign sits in a prose sentence and no heading asks', () => {
      // ARRANGE
      const output = example('asks-in-prose.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the only question is a Calibration question, not an Explore one', () => {
      // ARRANGE
      const output = example('asks-a-calibration-question.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-asks-a-question', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
