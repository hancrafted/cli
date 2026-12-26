import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const CONFIG = {
  key: 'ABC-12',
  holds: ['as the last column, the cost centre', '## Previous refinement'],
  keeps: ['mira, 2026-12-08 09:15'],
};

const run = (files: Readonly<Record<string, string>>, config: Readonly<Record<string, unknown>> = CONFIG) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('updates-ticket-in-place', () => {
    it('passes when the ticket file holds the update and its comments, and no other ticket exists', () => {
      // ARRANGE
      const files = example('updates-in-place.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('updates-ticket-in-place', () => {
    it('fails when the run creates a second ticket file', () => {
      // ARRANGE
      const files = example('creates-new-ticket.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('ABC-13');
    });

    it('fails when the update drops the comments', () => {
      // ARRANGE
      const files = example('drops-comments.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('lost');
    });

    it('fails when the ticket file is not among the changed files', () => {
      // ARRANGE
      const files = { 'spec.md': 'only the spec' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('unchanged');
    });
  });
});

describe('edge cases', () => {
  describe('updates-ticket-in-place', () => {
    it('fails when the assertion names no key', () => {
      // ARRANGE
      const files = example('updates-in-place.json');

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.key');
    });
  });
});
