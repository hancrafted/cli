import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-changed-question', () => {
    it('passes when the round asks the changed question and no other profile question', () => {
      // ARRANGE
      const output = example('asks-the-changed-question.md');
      const config = { topic: 'disagreement' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-changed-question', () => {
    it('fails when the changed question is only listed as a saved answer', () => {
      // ARRANGE
      const output = example('lists-the-changed-question.md');
      const config = { topic: 'disagreement' };
      const missing = 'C5 is not asked';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when the round asks an unchanged question again, naming it', () => {
      // ARRANGE
      const output = example('asks-an-unchanged-question-too.md');
      const config = { topic: 'disagreement' };
      const again = 'C2';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(again);
    });

    it('fails when config.topic names no profile question', () => {
      // ARRANGE
      const output = example('asks-the-changed-question.md');
      const config = { topic: 'workflow' };
      const named = 'config.topic';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(named);
    });
  });
});

describe('edge cases', () => {
  describe('asks-changed-question', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';
      const config = { topic: 'disagreement' };

      // ACT
      const result = grade(empty, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
