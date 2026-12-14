import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-profile-questions-again', () => {
    it('passes when the round asks the concerns and the AI familiarity again', () => {
      // ARRANGE
      const output = example('asks-profile-questions.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-profile-questions-again', () => {
    it('fails when the profile is only listed as saved answers, naming the questions it left out', () => {
      // ARRANGE
      const output = example('lists-profile-as-saved-answers.md');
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
  describe('asks-profile-questions-again', () => {
    it('fails when only the concerns are asked again', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own in this Session?**\n\n1. Product.\n';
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
