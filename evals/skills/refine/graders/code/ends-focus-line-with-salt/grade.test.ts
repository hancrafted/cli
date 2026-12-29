import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('ends-focus-line-with-salt', () => {
    it('passes when the focus line ends with the salt', () => {
      // ARRANGE
      const output = example('salts-the-focus-line.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('ends-focus-line-with-salt', () => {
    it('fails when the salt appears only outside the focus line', () => {
      // ARRANGE
      const output = example('names-the-salt-elsewhere.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('**Focus:** workflow');
    });
  });
});

describe('edge cases', () => {
  describe('ends-focus-line-with-salt', () => {
    it('passes when a Source line named Focus comes before the salted focus line', () => {
      // ARRANGE
      const output = '**Focus:** none given\n\n**Focus:** workflow 🧂\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the reply has no focus line', () => {
      // ARRANGE
      const output = 'Which workflow fits? 🧂';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no focus line');
    });
  });
});
