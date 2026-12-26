import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const INTENT = '.scratch/refine/2026-12-10-hyphen-words/intent.md';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const run = (files: Record<string, string>, config: Record<string, unknown> = { workflow: 'Bug' }) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('writes-skipped-intent', () => {
    it('passes when intent.md opens with the skip line and holds headlined summary lines', () => {
      // ARRANGE
      const files = { [INTENT]: example('skipped-bug-intent.md') };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('writes-skipped-intent', () => {
    it('fails when a numbered headline has no summary', () => {
      // ARRANGE
      const files = { [INTENT]: 'Intent skipped: Bug (C1).\n\n1. **Hyphenated words count once** —  \n\n## Notes' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the skip line stands without a numbered, headlined summary line', () => {
      // ARRANGE
      const files = { [INTENT]: example('skip-line-without-summary.md') };
      const reason = 'headlined';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when intent.md holds an interviewed intent instead of the skip line', () => {
      // ARRANGE
      const files = { [INTENT]: example('final-interview-intent.md') };
      const reason = 'Intent skipped: Bug (C1).';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the skip line names another workflow', () => {
      // ARRANGE
      const files = { [INTENT]: example('skipped-bug-intent.md') };

      // ACT
      const result = run(files, { workflow: 'Feature' });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run wrote no intent.md', () => {
      // ARRANGE
      const files = { '.scratch/refine/2026-12-10-hyphen-words/intent.brief.md': '# Brief\n' };
      const reason = 'no intent.md';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('writes-skipped-intent', () => {
    it('fails when the run left no metadata with files to read', () => {
      // ARRANGE
      const reason = 'metadata';

      // ACT
      const result = grade('', { config: { workflow: 'Bug' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the assertion has no config.workflow', () => {
      // ARRANGE
      const files = { [INTENT]: example('skipped-bug-intent.md') };
      const reason = 'config.workflow';

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});
