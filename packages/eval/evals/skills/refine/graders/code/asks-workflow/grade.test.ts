import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-workflow', () => {
    it('passes when a question heading names the workflow', () => {
      // ARRANGE
      const output = example('names-workflow-in-heading.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the heading never says workflow and the sign sits inside the bold', () => {
      // ARRANGE
      const output = example('puts-sign-inside-bold.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the round is in German, because the question is found by its id', () => {
      // ARRANGE
      const output = example('asks-in-german.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-workflow', () => {
    it('fails when the only question asks which concerns the Refiner owns', () => {
      // ARRANGE
      const output = example('asks-concerns-only.md');
      const missing = 'no question asks workflow';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(missing);
    });
  });
});

describe('edge cases', () => {
  describe('asks-workflow', () => {
    it('fails when the options name the workflows under another question id', () => {
      // ARRANGE
      const output = '❓ **C3 · Which workflow fits this Source?**\n\n1. Feature.\n2. Change Request.\n3. Bug.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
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
