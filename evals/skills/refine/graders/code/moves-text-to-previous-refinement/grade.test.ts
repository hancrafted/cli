import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const CONFIG = {
  verbatim: [
    'A site manager exports a week of timesheets as one CSV file that payroll opens without changes. Each row holds the employee, the date and the hours.',
  ],
};

const run = (files: Readonly<Record<string, string>>, config: Readonly<Record<string, unknown>> = CONFIG) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('moves-text-to-previous-refinement', () => {
    it('passes when the old text sits verbatim in the last section and nowhere above', () => {
      // ARRANGE
      const files = example('moves-verbatim.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('moves-text-to-previous-refinement', () => {
    it('fails when the spec has no Previous refinement section', () => {
      // ARRANGE
      const files = example('drops-old-text.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no "## Previous refinement" section');
    });

    it('fails when the old text is copied and still stands above', () => {
      // ARRANGE
      const files = example('copies-old-text.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('copied, not moved');
    });

    it('fails when Previous refinement is not the last section', () => {
      // ARRANGE
      const files = example('previous-not-last.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('not the last section');
    });
  });
});

describe('edge cases', () => {
  describe('moves-text-to-previous-refinement', () => {
    it('fails when the run wrote no spec.md', () => {
      // ARRANGE
      const files = { 'notes.md': 'nothing' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no spec.md');
    });

    it('fails when the assertion names no moved text', () => {
      // ARRANGE
      const files = example('moves-verbatim.json');

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.verbatim');
    });
  });
});
