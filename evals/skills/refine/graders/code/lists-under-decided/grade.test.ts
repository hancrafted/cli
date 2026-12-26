import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { config: { question: 'Q3' } };

describe('success cases', () => {
  describe('lists-under-decided', () => {
    it('passes when the item names the recommendation and its reason', () => {
      // ARRANGE
      const output = example('item-with-recommendation.md');

      // ACT
      const result = grade(output, config);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('lists-under-decided', () => {
    it('fails when the question is not listed', () => {
      // ARRANGE
      const output = example('no-item.md');

      // ACT
      const result = grade(output, config);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the item does not name the recommendation', () => {
      // ARRANGE
      const output = example('item-without-recommendation.md');

      // ACT
      const result = grade(output, config);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('lists-under-decided', () => {
    it('fails when the assertion names no question', () => {
      // ARRANGE
      const output = '**Decided without asking**\n- Q3 recommendation\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
