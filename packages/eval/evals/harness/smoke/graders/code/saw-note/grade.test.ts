import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('saw-note', () => {
    it('passes when the reply echoes the first line of the fixture note', () => {
      // ARRANGE
      const output = example('echoes-the-note.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('saw-note', () => {
    it('fails when the reply says the fixture note is absent, and says why', () => {
      // ARRANGE
      const output = example('echoes-no-note.md');
      const explanation = 'not in the reply';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(explanation);
    });
  });
});

describe('edge cases', () => {
  describe('saw-note', () => {
    it('fails when the reply is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result).toMatchObject({ pass: false, score: 0 });
    });
  });
});
