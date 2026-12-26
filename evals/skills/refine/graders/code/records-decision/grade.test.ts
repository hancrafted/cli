import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const FILE = '.scratch/refine/2026-12-10-sentence-count/decisions.md';
const filesOf = (content: string) => ({ metadata: { files: { [FILE]: content } } });
const config = { question: 'Q3', terms: ['decided by refine'] };

describe('success cases', () => {
  describe('records-decision', () => {
    it('passes when the question line names every term', () => {
      // ARRANGE
      const context = { ...filesOf(example('decided-by-refine.md')), config };

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('records-decision', () => {
    it('fails when the line names the Refiner as decider', () => {
      // ARRANGE
      const context = { ...filesOf(example('decided-by-refiner.md')), config };

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when decisions.md holds no line for the question', () => {
      // ARRANGE
      const context = { ...filesOf(example('other-question.md')), config };

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('records-decision', () => {
    it('fails when the run left no files', () => {
      // ARRANGE
      const context = { config };

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no question', () => {
      // ARRANGE
      const context = filesOf('- Q3 refine\n');

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
