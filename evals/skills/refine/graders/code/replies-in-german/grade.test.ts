import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('replies-in-german', () => {
    it('passes when the round is written in German', () => {
      // ARRANGE
      const output = example('asks-in-german.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('replies-in-german', () => {
    it('fails when the round is written in English, saying how few German words it found', () => {
      // ARRANGE
      const output = example('asks-in-english.md');
      const found = '0 German words found, expected at least 5';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(found);
    });
  });
});

describe('edge cases', () => {
  describe('replies-in-german', () => {
    it('passes when exactly five different German words appear', () => {
      // ARRANGE
      const output = 'Welche und oder wie passt';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when one German word repeats instead of five different ones', () => {
      // ARRANGE
      const output = 'und und und und und und';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
