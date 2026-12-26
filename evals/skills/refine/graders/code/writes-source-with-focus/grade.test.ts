import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const config = { focus: 'only the export format', holds: ['ABC-12', 'ABC-40', 'semicolon'] };

const run = (files: Record<string, string> | undefined, settings: Record<string, unknown> = config) =>
  grade('', { config: settings, metadata: files === undefined ? undefined : { files } });

describe('success cases', () => {
  describe('writes-source-with-focus', () => {
    it('passes when source.md holds the Focus section and every named ticket fact', () => {
      // ARRANGE
      const files = example('source-with-focus.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the Focus section differs from the focus only in case', () => {
      // ARRANGE
      const files = example('source-with-focus.json');

      // ACT
      const result = run(files, { ...config, focus: 'Only The Export Format' });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('writes-source-with-focus', () => {
    it('fails when source.md has no Focus section', () => {
      // ARRANGE
      const files = example('source-without-focus.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('## Focus');
    });

    it('fails when a folded-in ticket fact is missing', () => {
      // ARRANGE
      const files = example('source-with-focus.json');

      // ACT
      const result = run(files, { ...config, holds: ['ABC-99'] });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('ABC-99');
    });
  });
});

describe('edge cases', () => {
  describe('writes-source-with-focus', () => {
    it('fails when the run wrote no source.md', () => {
      // ARRANGE
      const files = { '.scratch/refine/ABC-12-export-csv/calibration.md': '# Calibration' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no source.md');
    });
  });
});
