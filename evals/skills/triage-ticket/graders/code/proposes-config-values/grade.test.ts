import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = {
  fields: {
    kind: { values: ['fault', 'wish'], expected: 'wish' },
    area: { values: ['checkout', 'catalogue', 'none'], expected: 'none' },
  },
};

describe('success cases', () => {
  describe('proposes-config-values', () => {
    it('passes when each field has its value', () => {
      // ARRANGE
      const output = example('gives-each-value.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('proposes-config-values', () => {
    it('fails when a field has the nearest value instead of none', () => {
      // ARRANGE
      const output = example('takes-the-nearest-area.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when a field is missing', () => {
      // ARRANGE
      const output = '**kind**: `kind:wish`';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('proposes-config-values', () => {
    it('passes when a reason names the value that was not chosen', () => {
      // ARRANGE
      const output = '**kind**: `kind:wish`, and not a fault.\n**area**: none, because the checkout stays.';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the value is only part of another word', () => {
      // ARRANGE
      const output = '**kind**: wishful\n**area**: none';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no fields', () => {
      // ARRANGE
      const output = example('gives-each-value.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
