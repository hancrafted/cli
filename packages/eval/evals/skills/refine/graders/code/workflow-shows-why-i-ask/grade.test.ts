import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('passes when the round ends with the Why I ask line', () => {
      // ARRANGE
      const output = example('round-with-why-i-ask.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('fails when the round has no Why I ask line', () => {
      // ARRANGE
      const output = example('round-without-why-i-ask.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the phrase sits inside a sentence, not on a line of its own', () => {
      // ARRANGE
      const output = 'This is the reason Why I ask: nothing special.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
