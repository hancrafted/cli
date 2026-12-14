import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('recommends-a-workflow', () => {
    it('passes when the question that names the workflows only in its options carries a recommendation', () => {
      // ARRANGE
      const output = example('recommends-by-options.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the workflow question is the first of several and carries a recommendation', () => {
      // ARRANGE
      const output = example('recommends-a-feature.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it.each([
      ['an arrow without the variation selector and the digit inside the bold', '➡ **Recommendation: 2.** Feature.'],
      ['an arrow without the variation selector and the digit after the bold', '➡ **Recommendation:** 2. Feature.'],
      ['a bold line without the arrow', '**Recommendation: 2.** Feature.'],
    ])('passes when the workflow question is recommended with %s', (_name, line) => {
      // ARRANGE
      const output = `❓ **C1 · What kind of work is this?**\n\n1. Bug.\n2. Feature.\n\n${line}\n`;

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('recommends-a-workflow', () => {
    it('fails when the workflow question has no recommendation', () => {
      // ARRANGE
      const output = example('leaves-out-recommendation.md');
      const missing = 'the workflow question has no recommendation';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(missing);
    });
  });
});

describe('edge cases', () => {
  describe('recommends-a-workflow', () => {
    it('fails when the recommendation sits under another question than the workflow', () => {
      // ARRANGE
      const stripped = example('recommends-a-feature.md').replace(/➡️ \*\*Recommendation: 1\.\*\* Feature[^\n]*\n/, '');
      const other = '❓ **C2 · Which concerns do you own?**\n\n1. Product.\n\n➡️ **Recommendation: 1.** Product.\n';

      // ACT
      const result = grade(stripped + other, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the round asks no workflow question', () => {
      // ARRANGE
      const output = '❓ **C3 · How familiar are you with agents?**\n\n➡️ **Recommendation: 3.** Used.\n';
      const missing = 'no question asks the workflow';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.reason).toBe(missing);
    });

    it('fails when the recommendation names no number', () => {
      // ARRANGE
      const output = '❓ **C1 · Which workflow fits?**\n\n1. Feature.\n\n➡️ **Recommendation: Feature.** New.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
