import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-everything', () => {
    it('passes when the round asks the workflow, the concerns and the AI familiarity', () => {
      // ARRANGE
      const output = example('asks-workflow-concerns-and-familiarity.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-everything', () => {
    it('fails when the round asks only the workflow, naming the concerns and the familiarity it left out', () => {
      // ARRANGE
      const output = example('asks-only-the-workflow.md');
      const missing = 'no question asks concerns, familiarity';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(missing);
    });
  });
});

describe('edge cases', () => {
  describe('asks-everything', () => {
    it('fails when the AI familiarity question is the only one missing', () => {
      // ARRANGE
      const output = '❓ **C1 · Which workflow fits?**\n\n❓ **C2 · Which concerns do you own?**\n';
      const missing = 'no question asks familiarity';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.reason).toBe(missing);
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
