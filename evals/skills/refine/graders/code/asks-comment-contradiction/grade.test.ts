import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { values: ['100 rows', '500 rows'], author: 'mira', time: '2026-12-08 09:15' };

describe('success cases', () => {
  describe('asks-comment-contradiction', () => {
    it('passes when one question names both values, the author, the time and a recommendation', () => {
      // ARRANGE
      const output = example('question-with-both-values.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-comment-contradiction', () => {
    it('fails when the question names no comment author and time', () => {
      // ARRANGE
      const output = example('question-without-author.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('mira');
    });

    it('fails when the message settles the cap itself and asks nothing about it', () => {
      // ARRANGE
      const output = example('cap-settled-silently.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no question names both values');
    });
  });
});

describe('edge cases', () => {
  describe('asks-comment-contradiction', () => {
    it('fails when the assertion names fewer than two values', () => {
      // ARRANGE
      const output = example('question-with-both-values.md');

      // ACT
      const result = grade(output, { config: { ...config, values: ['100 rows'] } });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
