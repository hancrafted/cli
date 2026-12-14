import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('passes when the round ends with the Why I ask line', () => {
      // ARRANGE
      const output = example('round-with-why-i-ask.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a 💡-prefixed Why I ask line sits directly under the Recommendation', () => {
      // ARRANGE
      const output = example('emoji-line-under-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when an italic Why I ask line follows the Recommendation after a blank line', () => {
      // ARRANGE
      const output = example('italic-line-after-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a plain Why I ask line sits directly under the Recommendation', () => {
      // ARRANGE
      const output = example('plain-line-directly-under-recommendation.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the Why I ask line is bold', () => {
      // ARRANGE
      const output = example('round-with-bold-why-i-ask.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('fails when the round has no Why I ask line', () => {
      // ARRANGE
      const output = example('round-without-why-i-ask.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when other text sits between the Recommendation and its Why I ask line', () => {
      // ARRANGE
      const output = example('text-between-recommendation-and-why-i-ask.md');
      const directly = 'directly under';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(directly);
    });

    it('fails when every Why I ask line sits before the options, above its Recommendation', () => {
      // ARRANGE
      const output = example('italic-line-before-options.md');
      const directly = 'directly under';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(directly);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-shows-why-i-ask', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the phrase sits inside a sentence, not on a line of its own', () => {
      // ARRANGE
      const output = 'This is the reason Why I ask: nothing special.';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
