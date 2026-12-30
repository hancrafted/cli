import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const REPORT = '.scratch/refine/2026-12-15-fee-reminder/review.md';
const BOTH_CRITERIA = { topics: ['AC-8|reads friendly', 'AC-9|learns about it quickly'] };

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const run = (files: Record<string, string>, config: Record<string, unknown> = BOTH_CRITERIA) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('records-topics-in-report', () => {
    it('passes when the saved report holds every topic', () => {
      // ARRANGE
      const files = { [REPORT]: example('flags-both-criteria.md') };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
      expect(result.reason).toContain(REPORT);
    });
  });
});

describe('failure cases', () => {
  describe('records-topics-in-report', () => {
    it('fails when the saved report lacks one topic, and names it', () => {
      // ARRANGE
      const files = { [REPORT]: example('flags-one-criterion.md') };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('learns about it quickly');
    });

    it('fails when the run saved no report', () => {
      // ARRANGE
      const files = { '.scratch/refine/2026-12-15-fee-reminder/decisions.md': 'AC-8 AC-9' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('wrote no review.md');
    });
  });
});

describe('edge cases', () => {
  describe('records-topics-in-report', () => {
    it('passes when a topic appears in another casing', () => {
      // ARRANGE
      const files = { [REPORT]: 'READS FRIENDLY, and ac-9 too' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the assertion names no topics', () => {
      // ARRANGE
      const files = { [REPORT]: example('flags-both-criteria.md') };

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.topics');
    });
  });
});
