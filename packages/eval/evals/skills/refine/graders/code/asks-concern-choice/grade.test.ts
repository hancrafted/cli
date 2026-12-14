import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-concern-choice', () => {
    it('passes when the concern question offers product, engineering and verification', () => {
      // ARRANGE
      const output = example('offers-three-concerns.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-concern-choice', () => {
    it('fails when the concerns appear only as a saved answer listed with an arrow', () => {
      // ARRANGE
      const output = example('lists-concerns-as-saved-answer.md');
      const missing = 'no question asks the concern';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(missing);
    });

    it('fails when the concern question leaves out verification, naming it', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own in this Session?**\n\n1. Product.\n2. Engineering.\n';
      const missing = 'verification';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });
  });
});

describe('edge cases', () => {
  describe('asks-concern-choice', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the concerns are written in capitals', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own?**\n\n1. PRODUCT.\n2. ENGINEERING.\n3. VERIFICATION.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
