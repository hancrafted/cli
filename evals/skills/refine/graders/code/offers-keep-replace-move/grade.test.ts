import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = {
  sections: ['Problem Statement', 'Solution Description', 'Acceptance Criteria', 'Out of Scope'],
  untouched: ['Problem Statement', 'Out of Scope'],
};

describe('success cases', () => {
  describe('offers-keep-replace-move', () => {
    it('passes when every section is a choice and the untouched ones are recommended keep', () => {
      // ARRANGE
      const output = example('offers-each-section.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when each section is its own question and the recommendation picks keep for the untouched ones', () => {
      // ARRANGE
      const output = example('offers-each-section-as-a-question.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('offers-keep-replace-move', () => {
    it('fails when the round offers no section choices', () => {
      // ARRANGE
      const output = example('rewrites-everything.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no section choice is offered');
    });

    it('fails when an untouched section is recommended replace', () => {
      // ARRANGE
      const output = example('recommends-replace-for-untouched.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('is not recommended keep');
    });
  });
});

describe('edge cases', () => {
  describe('offers-keep-replace-move', () => {
    it('fails when the assertion names no sections', () => {
      // ARRANGE
      const output = example('offers-each-section.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.sections');
    });
  });
});
