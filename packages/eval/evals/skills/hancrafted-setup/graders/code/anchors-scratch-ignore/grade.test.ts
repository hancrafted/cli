import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const changedIgnore = (text: string) => ({ files: { '.gitignore': text } });
const config = { kept: ['node_modules/', '.worktrees/'] };

describe('success cases', () => {
  describe('anchors-scratch-ignore', () => {
    it('passes when .gitignore holds only the anchored /.scratch/ and keeps its other lines', () => {
      // ARRANGE
      const metadata = changedIgnore(example('anchored-only.txt'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('anchors-scratch-ignore', () => {
    it('fails when the unanchored .scratch/ line is still there', () => {
      // ARRANGE
      const metadata = changedIgnore(example('both-lines.txt'));
      const expected = 'unanchored';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when both scratch lines were deleted', () => {
      // ARRANGE
      const metadata = changedIgnore('node_modules/\n.worktrees/\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('anchors-scratch-ignore', () => {
    it('fails when a line the repo needs went with the old one', () => {
      // ARRANGE
      const metadata = changedIgnore('/.scratch/\n.worktrees/\n');
      const expected = 'lost node_modules/';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.reason).toContain(expected);
    });

    it('fails when the run left .gitignore unchanged', () => {
      // ARRANGE
      const metadata = { files: {} };

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
