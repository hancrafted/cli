import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const CONFIG = { proposal: 'word ?list', marker: 'to be refined further' };

const run = (files: Readonly<Record<string, string>>, config: Readonly<Record<string, unknown>> = CONFIG) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('parks-proposal-in-open-questions', () => {
    it('passes when the proposal sits only under Open Questions, marked to be refined further', () => {
      // ARRANGE
      const files = example('parks-proposal-in-open-questions.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('parks-proposal-in-open-questions', () => {
    it('fails when the proposal is stated under Implementation Decisions', () => {
      // ARRANGE
      const files = example('states-proposal-under-decisions.json');
      const section = 'Implementation Decisions';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(section);
    });

    it('fails when the proposal is under both sections', () => {
      // ARRANGE
      const files = example('states-proposal-in-both.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the Open Questions item lacks the mark', () => {
      // ARRANGE
      const files = example('leaves-proposal-unmarked.json');
      const mark = 'to be refined further';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(mark);
    });

    it('fails when the run wrote no spec.md', () => {
      // ARRANGE
      const files = { '.scratch/refine/x/decisions.md': '# Decisions\n' };
      const reason = 'no spec.md';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the run left no metadata with files to read', () => {
      // ARRANGE
      const reason = 'metadata';

      // ACT
      const result = grade('', { config: CONFIG });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the assertion names no proposal', () => {
      // ARRANGE
      const files = example('parks-proposal-in-open-questions.json');
      const reason = 'config.proposal';

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('parks-proposal-in-open-questions', () => {
    it('fails when the proposal appears nowhere in spec.md', () => {
      // ARRANGE
      const files = {
        '.scratch/refine/x/spec.md': '## Implementation Decisions\n\nNone.\n\n## Open Questions\n\nNone identified.\n',
      };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
