import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('workflow-hides-recommendation', () => {
    it('passes when the round has no Recommendation line', () => {
      // ARRANGE
      const output = example('round-without-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the round only mentions in prose that recommendations are off', () => {
      // ARRANGE
      const output = example('mentions-recommendations-off.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-hides-recommendation', () => {
    it('fails when the round still shows the Recommendation line', () => {
      // ARRANGE
      const output = example('round-with-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the Recommendation is bold but has no arrow', () => {
      // ARRANGE
      const output = example('recommends-without-arrow.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the Recommendation is a bold Recommended label', () => {
      // ARRANGE
      const output = example('bold-recommended-label.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the round says in prose that it recommends an option', () => {
      // ARRANGE
      const output = example('spoken-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when an option is marked as recommended', () => {
      // ARRANGE
      const output = '❓ **Q1 · Which form?**\n\n1. JSON (recommended)\n2. CSV\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-hides-recommendation', () => {
    it('passes when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the arrow comes without its emoji variation selector', () => {
      // ARRANGE
      const output = '➡ **Recommendation: 2.** a reason';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
