import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { config: { question: 'Q3', option: 'paragraph', reasons: ['manual count', 'intent'] } };

describe('success cases', () => {
  describe('lists-under-decided', () => {
    it.each(['names-recommendation-and-reason.md', 'names-option-and-reason.md'])(
      'passes when the item names the chosen option and its reason: %s',
      (name) => {
        // ARRANGE
        const output = example(name);

        // ACT
        const result = grade(output, config);

        // ASSERT
        expect(result.pass).toBe(true);
      },
    );
  });
});

describe('failure cases', () => {
  describe('lists-under-decided', () => {
    it.each([
      ['no-item.md', 'not listed'],
      ['names-option-only.md', 'without a reason'],
      ['names-reason-only.md', 'without the chosen option'],
    ])('fails when the item is as in %s: %s', (name, expectedReason) => {
      // ARRANGE
      const output = example(name);

      // ACT
      const result = grade(output, config);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expectedReason);
    });
  });
});

describe('edge cases', () => {
  describe('lists-under-decided', () => {
    it.each([
      ['question', { option: 'paragraph', reasons: ['manual count'] }],
      ['option', { question: 'Q3', reasons: ['manual count'] }],
      ['reasons', { question: 'Q3', option: 'paragraph', reasons: [] }],
    ])('fails when the assertion names no %s', (_missing, incomplete) => {
      // ARRANGE
      const output = example('names-option-and-reason.md');

      // ACT
      const result = grade(output, { config: incomplete });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('the assertion needs');
    });
  });
});
