import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const mira = { author: 'mira', time: '2026-12-08 09:15', text: 'cost centre' };
const tomas = { author: 'tomas', time: '2026-12-09 14:40', text: 'weekly overview' };

const run = (files: Record<string, string>, comments: unknown[]) =>
  grade('', { config: { comments }, metadata: { files } });

describe('success cases', () => {
  describe('lists-comments-with-author-time', () => {
    it('passes when each comment sits on one line with its author and time', () => {
      // ARRANGE
      const files = example('comments-with-author-time.json');

      // ACT
      const result = run(files, [mira]);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('lists-comments-with-author-time', () => {
    it('fails when a comment line lacks its time', () => {
      // ARRANGE
      const files = example('comment-without-time.json');

      // ACT
      const result = run(files, [mira, tomas]);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('mira');
    });
  });
});

describe('edge cases', () => {
  describe('lists-comments-with-author-time', () => {
    it('fails when the assertion names no comment', () => {
      // ARRANGE
      const files = example('comments-with-author-time.json');

      // ACT
      const result = run(files, []);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
