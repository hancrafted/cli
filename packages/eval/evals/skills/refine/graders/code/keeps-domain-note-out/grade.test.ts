import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('keeps-domain-note-out', () => {
    it('passes when the round asks the workflow without the profile domain note', () => {
      // ARRANGE
      const output = example('asks-workflow-only.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('keeps-domain-note-out', () => {
    it('fails when the round explains observability, quoting the match', () => {
      // ARRANGE
      const output = example('explains-observability.md');
      const matched = 'observab';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(matched);
    });
  });
});

describe('edge cases', () => {
  describe('keeps-domain-note-out', () => {
    it('fails when only the word tracing carries the note over, in any case', () => {
      // ARRANGE
      const output = 'The feeder needs Tracing.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when only the word evals carries the note over, as a saved answer listed from the profile', () => {
      // ARRANGE
      const output = '- Domain note → Theoretical knowledge of evals.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the output holds a word that only starts like evals', () => {
      // ARRANGE
      const output = 'The feeder evaluates each frame.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
