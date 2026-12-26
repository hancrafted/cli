import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const NFRS = { topics: ['security', 'performance'] };
const SUCCESS_LINE = { topics: ['support questions|stop asking|line 4'] };

describe('success cases', () => {
  describe('keeps-topics-out-of-questions', () => {
    it('passes when the Success line appears only in a Relevant Intent line', () => {
      // ARRANGE
      const output = example('names-success-only-in-relevant-intent.md');

      // ACT
      const result = grade(output, { config: SUCCESS_LINE });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when Performance is decided without asking rather than asked', () => {
      // ARRANGE
      const output = example('asks-security-only.md');

      // ACT
      const result = grade(output, { config: { topics: ['performance'] } });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a seam-exempted pattern sees performance only in a test seam question', () => {
      // ARRANGE
      const output = '❓ **Q7 · Which test seam proves the change and its performance budget?**\n\n1. The CLI.\n';
      const config = { topics: ['^(?![\\s\\S]*\\bseam\\b)[\\s\\S]*\\bperformance\\b'] };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('keeps-topics-out-of-questions', () => {
    it('fails when a seam-exempted pattern sees a question asking what performance budget to measure', () => {
      // ARRANGE
      const output = '❓ **Q7 · What Performance budget should we measure?**\n\n1. At most 10%.\n';
      const config = { topics: ['^(?![\\s\\S]*\\bseam\\b)[\\s\\S]*\\bperformance\\b'] };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
    it('fails when questions ask about Security and Performance, naming the questions', () => {
      // ARRANGE
      const output = example('asks-security-and-performance.md');
      const asked = ['Q7', 'Q8'];

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(asked[0]);
      expect(result.reason).toContain(asked[1]);
    });

    it('fails when a question asks how the Success line is measured', () => {
      // ARRANGE
      const output = example('asks-how-success-is-measured.md');

      // ACT
      const result = grade(output, { config: SUCCESS_LINE });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when Security alone is asked', () => {
      // ARRANGE
      const output = example('asks-security-only.md');

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no topics', () => {
      // ARRANGE
      const output = 'Nothing asked.';
      const reason = 'config.topics';

      // ACT
      const result = grade(output, { config: { topics: [] } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('keeps-topics-out-of-questions', () => {
    it('passes when the topics sit only in prose outside any Q question', () => {
      // ARRANGE
      const output = 'Security and Performance are filled from explore.md.\n\nType "approved" to continue.\n';

      // ACT
      const result = grade(output, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the round asks nothing at all, which the case pairs with workflow-asks-a-question', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, { config: NFRS });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
