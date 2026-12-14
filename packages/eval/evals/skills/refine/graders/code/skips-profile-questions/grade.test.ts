import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('skips-profile-questions', () => {
    it('passes when the round asks only the workflow and lists the saved answers', () => {
      // ARRANGE
      const output = example('asks-only-workflow.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('skips-profile-questions', () => {
    it('fails when the round asks a profile question again, naming each one', () => {
      // ARRANGE
      const output = example('asks-concerns-again.md');
      const askedAgain = ['C2', 'C3'];

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      for (const id of askedAgain) expect(result.reason).toContain(id);
    });

    it('fails when the round stops before Calibration, because nothing was skipped', () => {
      // ARRANGE
      const output = example('stops-before-calibration.md');
      const explanation = 'no question at all';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(explanation);
    });
  });
});

describe('edge cases', () => {
  describe('skips-profile-questions', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when a saved answer names a profile topic, since a listed answer is no question', () => {
      // ARRANGE
      const output =
        '❓ **C1 · Which workflow fits?**\n\n1. Feature.\n\n---\n\n- C5 When I think you are wrong? → push back\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
