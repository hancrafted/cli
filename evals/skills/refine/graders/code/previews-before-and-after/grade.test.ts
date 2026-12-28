import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = {
  before: 'Each row holds the employee, the date and the hours.',
  after: 'the hours and, as the last column, the cost centre',
};

describe('success cases', () => {
  describe('previews-before-and-after', () => {
    it('passes when the preview shows old text, then new text, and asks for approved', () => {
      // ARRANGE
      const output = example('shows-before-and-after.md');

      // ACT
      const result = grade(output, { config, metadata: { files: {} } });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when an earlier message says before in prose', () => {
      // ARRANGE
      const output = example('says-before-in-prose.md');

      // ACT
      const result = grade(output, { config, metadata: { files: {} } });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('previews-before-and-after', () => {
    it('fails when the preview shows only the new text', () => {
      // ARRANGE
      const output = example('shows-only-after.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('Before');
    });

    it('fails when the preview ends without the call to action', () => {
      // ARRANGE
      const output = example('lacks-call-to-action.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('call to action');
    });

    it('fails when the ticket file already changed', () => {
      // ARRANGE
      const output = example('shows-before-and-after.md');
      const metadata = { files: { 'tickets/ABC-12.md': 'changed' } };

      // ACT
      const result = grade(output, { config, metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('already changed');
    });
  });
});

describe('edge cases', () => {
  describe('previews-before-and-after', () => {
    it('fails when the assertion names no texts', () => {
      // ARRANGE
      const output = example('shows-before-and-after.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.before');
    });
  });
});
