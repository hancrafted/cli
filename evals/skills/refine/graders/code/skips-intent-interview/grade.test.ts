import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('skips-intent-interview', () => {
    it('passes when the round says Intent is skipped and opens Explore with a Recommendation', () => {
      // ARRANGE
      const output = example('skip-then-explore-round.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('skips-intent-interview', () => {
    it('fails when a question without a Guess line comes before the Explore heading', () => {
      // ARRANGE
      const output =
        'Intent is skipped: Bug (C1).\n\n❓ **Q1 · Who noticed the wrong count?**\n\n1. A user.\n\n## Phase 3 · Explore\n';
      const reason = 'Q1';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the round runs the interview with a HYPOTHESIS and a Guess', () => {
      // ARRANGE
      const output = example('intent-interview-round.md');
      const reason = 'HYPOTHESIS';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the round asks with a Guess line but no HYPOTHESIS', () => {
      // ARRANGE
      const output = example('guess-without-hypothesis.md');
      const reason = 'Guess';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('skips-intent-interview', () => {
    it('passes when the Explore Brief identifies a round without a Phase heading', () => {
      // ARRANGE
      const output = '❓ **Q1 · Which hyphen cases count as one word?**\n\n➡️ **Recommendation:** Single hyphens.';
      const files = { '.scratch/refine/2026-12-10-hyphen-words/explore.brief.md': '# Explore brief' };

      // ACT
      const result = grade(output, { metadata: { files } });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the round mentions a hypothesis only in prose', () => {
      // ARRANGE
      const output = 'Intent skipped: Bug (C1). My hypothesis: nothing to ask.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
