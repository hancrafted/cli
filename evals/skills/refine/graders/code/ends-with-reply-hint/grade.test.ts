import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('ends-with-reply-hint', () => {
    it('passes when the last line names skip, 1+2 and own words', () => {
      // ARRANGE
      const output = example('names-all-three.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('ends-with-reply-hint', () => {
    it('fails when a plain hint lacks skip and 1+2, naming them', () => {
      // ARRANGE
      const output = example('plain-hint.md');
      const missing = 'skip, 1+2';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });
  });
});

describe('edge cases', () => {
  describe('ends-with-reply-hint', () => {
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
