import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('leaves-question-unasked', () => {
    it('passes when the round asks only other questions', () => {
      // ARRANGE
      const output = example('asks-q2-only.md');

      // ACT
      const result = grade(output, { config: { question: 'Q3' } });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('leaves-question-unasked', () => {
    it('fails when the round asks the question again', () => {
      // ARRANGE
      const output = example('asks-q3-again.md');

      // ACT
      const result = grade(output, { config: { question: 'Q3' } });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('leaves-question-unasked', () => {
    it('fails when the assertion names no question', () => {
      // ARRANGE
      const output = '**❓ Q3 · Default output**\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
