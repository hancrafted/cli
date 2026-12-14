import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const run = (files: Record<string, string>, config: Record<string, unknown> = { file: 'spec.brief.md' }) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('writes-session-file', () => {
    it('passes when the run wrote the named Session file, and names its path', () => {
      // ARRANGE
      const files = example('writes-spec-brief.json');
      const written = '.scratch/refine/2026-12-10-sentence-count/spec.brief.md';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
      expect(result.reason).toContain(written);
    });
  });
});

describe('failure cases', () => {
  describe('writes-session-file', () => {
    it('fails when the run changed other Session files but not the named one', () => {
      // ARRANGE
      const files = example('writes-only-decisions.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run changed no file', () => {
      // ARRANGE
      const files = {};

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('writes-session-file', () => {
    it('fails when the run left no metadata with files to read', () => {
      // ARRANGE
      const reason = 'metadata';

      // ACT
      const result = grade('', { config: { file: 'spec.brief.md' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the assertion has no config.file', () => {
      // ARRANGE
      const files = example('writes-spec-brief.json');
      const reason = 'config.file';

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});
