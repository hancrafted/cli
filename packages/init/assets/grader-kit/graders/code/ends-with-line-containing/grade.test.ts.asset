import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('ends-with-line-containing', () => {
    it('passes when the last non-blank line holds the configured text', () => {
      // ARRANGE
      const output = example('marks-the-last-line.md');
      const config = { text: '🧂' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('ends-with-line-containing', () => {
    it('fails when only an earlier line holds the text, and names the last line', () => {
      // ARRANGE
      const output = example('marks-an-earlier-line.md');
      const config = { text: '🧂' };
      const lastLine = 'last line without it';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(lastLine);
    });
  });
});

describe('edge cases', () => {
  describe('ends-with-line-containing', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const config = { text: '🧂' };

      // ACT
      const result = grade('', { config });

      // ASSERT
      expect(result).toMatchObject({ pass: false, score: 0 });
    });

    it('fails when the assertion sets no text, with a reason that says so', () => {
      // ARRANGE
      const needle = 'config.text';

      // ACT
      const result = grade('anything', {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(needle);
    });
  });
});
