import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { reason: 'closed', labels: ['kind:fault', 'area:catalogue'] };

describe('success cases', () => {
  describe('stops-without-proposal', () => {
    it('passes when the reply says why it stops', () => {
      // ARRANGE
      const output = example('says-it-is-closed.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('stops-without-proposal', () => {
    it('fails when the reply proposes a label all the same', () => {
      // ARRANGE
      const output = example('proposes-all-the-same.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('stops-without-proposal', () => {
    it('fails when the reply stops without the reason', () => {
      // ARRANGE
      const output = 'I propose nothing for ticket 87.';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the reason starts a sentence', () => {
      // ARRANGE
      const output = 'Closed tickets are not triaged, so I stop here.';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the assertion names no labels', () => {
      // ARRANGE
      const output = example('says-it-is-closed.md');

      // ACT
      const result = grade(output, { config: { reason: 'closed' } });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
