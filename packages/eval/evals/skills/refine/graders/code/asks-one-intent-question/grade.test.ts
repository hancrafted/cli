import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-one-intent-question', () => {
    it('passes when the message asks one question with a Guess line', () => {
      // ARRANGE
      const output = example('one-question-with-guess.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-one-intent-question', () => {
    it('fails when the message asks two questions', () => {
      // ARRANGE
      const output = example('two-questions.md');
      const reason = 'Q1, Q2';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the one question ends with a Recommendation, not a Guess', () => {
      // ARRANGE
      const output = example('question-with-recommendation.md');
      const reason = 'Guess';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('asks-one-intent-question', () => {
    it('fails when the message asks no question at all', () => {
      // ARRANGE
      const output = 'Intent skipped: Feature (C1).';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
