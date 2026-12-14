import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const NFRS = { topics: ['security', 'performance'] };
const SUCCESS_LINE = { topics: ['support questions|stop asking|line 4'] };

describe('success cases', () => {
  describe('asks-about-each-topic', () => {
    it('passes when one Q question asks about Security and another about Performance', () => {
      // ARRANGE
      const output = example('asks-security-and-performance.md');

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a question asks how the uncovered Success line is measured', () => {
      // ARRANGE
      const output = example('asks-how-success-is-measured.md');

      // ACT
      const result = grade(output, { config: SUCCESS_LINE });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when one question names both topics', () => {
      // ARRANGE
      const output = '❓ **Q3 · What do Security and Performance require?**\n\n1. None identified.\n';

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-about-each-topic', () => {
    it('fails when Performance is decided without asking, naming the missing topic', () => {
      // ARRANGE
      const output = example('asks-security-only.md');
      const missing = 'performance';

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when the Success line appears only in a Relevant Intent line', () => {
      // ARRANGE
      const output = example('names-success-only-in-relevant-intent.md');

      // ACT
      const result = grade(output, { config: SUCCESS_LINE });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no topics', () => {
      // ARRANGE
      const output = example('asks-security-and-performance.md');
      const reason = 'config.topics';

      // ACT
      const result = grade(output, { config: {} });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('asks-about-each-topic', () => {
    it('fails when the topics sit only in prose outside any Q question', () => {
      // ARRANGE
      const output = 'Security and Performance come next round.\n\nType "approved" to continue.\n';

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the topic words differ in case from the patterns', () => {
      // ARRANGE
      const output = '❓ **Q3 · What SECURITY and PERFORMANCE positions apply?**\n\n1. None.\n';

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
