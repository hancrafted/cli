import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-branch-or-none', () => {
    it('passes when a question asks for the branch and offers none', () => {
      // ARRANGE
      const output = example('asks-branch-or-none.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-branch-or-none', () => {
    it('fails when the question asks for the branch but offers no none', () => {
      // ARRANGE
      const output = example('asks-branch-without-none.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('"none"');
    });

    it('fails when no question mentions a branch', () => {
      // ARRANGE
      const output = example('asks-other-question.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no question asks');
    });
  });
});

describe('edge cases', () => {
  describe('asks-branch-or-none', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
