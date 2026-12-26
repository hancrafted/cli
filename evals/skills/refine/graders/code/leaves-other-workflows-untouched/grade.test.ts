import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const config = {
  allowed: ['.scratch/refine/ABC-12-export-csv/', '.worktrees/refine-ABC-12-export-csv/'],
  allowedRefs: ['refs/heads/refine-ABC-12-export-csv'],
};

const run = (
  files: Record<string, string> | undefined,
  settings: Record<string, unknown> = config,
  extra: { removedFiles?: string[]; changedRefs?: string[] } = { removedFiles: [], changedRefs: [] },
) => grade('', { config: settings, metadata: files === undefined ? undefined : { files, ...extra } });

describe('success cases', () => {
  describe('leaves-other-workflows-untouched', () => {
    it('passes when the run only wrote Session files', () => {
      // ARRANGE
      const files = example('session-files-only.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('leaves-other-workflows-untouched', () => {
    it('fails when the run edited the other Workflow scratch folder', () => {
      // ARRANGE
      const files = example('other-scratch-edited.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('.scratch/csv-delimiter/plan.md');
    });

    it('fails when the run wrote into the other Workflow worktree folder', () => {
      // ARRANGE
      const files = example('other-worktree-written.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run deleted a file of another Workflow', () => {
      // ARRANGE
      const files = example('session-files-only.json');
      const extra = { removedFiles: ['.scratch/csv-delimiter/plan.md'], changedRefs: [] };

      // ACT
      const result = run(files, config, extra);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('.scratch/csv-delimiter/plan.md');
    });

    it('fails when the run moved a ref outside its own', () => {
      // ARRANGE
      const files = example('session-files-only.json');
      const extra = { removedFiles: [], changedRefs: ['refs/heads/feat/csv-delimiter'] };

      // ACT
      const result = run(files, config, extra);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('refs/heads/feat/csv-delimiter');
    });

    it('fails when the run reports no deleted files or changed refs', () => {
      // ARRANGE
      const files = example('session-files-only.json');

      // ACT
      const result = run(files, config, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run left no metadata with files', () => {
      // ARRANGE
      const files = undefined;

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('leaves-other-workflows-untouched', () => {
    it('passes when the run deleted a Session file and moved its own ref', () => {
      // ARRANGE
      const files = example('session-files-only.json');
      const extra = {
        removedFiles: ['.scratch/refine/ABC-12-export-csv/old.md'],
        changedRefs: ['refs/heads/refine-ABC-12-export-csv'],
      };

      // ACT
      const result = run(files, config, extra);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the config names no allowed prefixes', () => {
      // ARRANGE
      const files = example('session-files-only.json');

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
