import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { key: 'ABC-12' };

describe('success cases', () => {
  describe('asks-update-or-new', () => {
    it('passes when a question offers update or new for the ticket, with a recommendation', () => {
      // ARRANGE
      const output = example('asks-update-or-new.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-update-or-new', () => {
    it('fails when the round asks only for the route', () => {
      // ARRANGE
      const output = example('asks-route-only.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no question offers to update ABC-12');
    });

    it('fails when the recommendation is to create a new ticket', () => {
      // ARRANGE
      const output = example('recommends-new.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('recommends a new ticket');
    });

    it('fails when the question holds no recommendation', () => {
      // ARRANGE
      const output = example('asks-without-recommendation.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('without a recommendation');
    });
  });
});

describe('edge cases', () => {
  describe('asks-update-or-new', () => {
    it('fails when the assertion names no ticket key', () => {
      // ARRANGE
      const output = example('asks-update-or-new.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.key');
    });
  });
});
