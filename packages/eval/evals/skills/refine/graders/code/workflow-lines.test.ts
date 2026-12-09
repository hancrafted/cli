import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import asksAQuestion from './workflow-asks-a-question.ts';
import hidesRecommendation from './workflow-hides-recommendation.ts';
import hidesWhyIAsk from './workflow-hides-why-i-ask.ts';
import showsRecommendation from './workflow-shows-recommendation.ts';
import showsWhyIAsk from './workflow-shows-why-i-ask.ts';

const labeled = (name: string): string =>
  readFileSync(path.join(import.meta.dirname, '../../labeled-outputs', name), 'utf8');

describe('workflow asks-a-question', () => {
  describe('success cases', () => {
    it('passes a round that asks a question', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-recommendation.md');

      // ACT
      const result = asksAQuestion(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('fails a run that stopped before asking, such as one that asked to migrate the home', () => {
      // ARRANGE
      const output = labeled('workflow-stops-before-asking.md');

      // ACT
      const result = asksAQuestion(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('workflow recommendation graders', () => {
  describe('success cases', () => {
    it('shows-recommendation passes a round with the Recommendation line', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-recommendation.md');

      // ACT
      const result = showsRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('hides-recommendation passes a round without the line', () => {
      // ARRANGE
      const output = labeled('workflow-round-hides-recommendation.md');

      // ACT
      const result = hidesRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('hides-recommendation fails a round that still shows the line', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-recommendation.md');

      // ACT
      const result = hidesRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('shows-recommendation fails a round without the line', () => {
      // ARRANGE
      const output = labeled('workflow-round-hides-recommendation.md');

      // ACT
      const result = showsRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('matches the arrow with or without its emoji variation selector', () => {
      // ARRANGE
      const output = '➡ **Recommendation: 2.** a reason';

      // ACT
      const result = showsRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('does not take the word Recommendation in prose for the line', () => {
      // ARRANGE
      const output = 'I have no Recommendation here, and no arrow.';

      // ACT
      const result = showsRecommendation(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('workflow Why I ask graders', () => {
  describe('success cases', () => {
    it('shows-why-i-ask passes a round that ends with the principle line', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-why-i-ask.md');

      // ACT
      const result = showsWhyIAsk(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('hides-why-i-ask passes a round without it', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-recommendation.md');

      // ACT
      const result = hidesWhyIAsk(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('shows-why-i-ask fails a round without the line', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-recommendation.md');

      // ACT
      const result = showsWhyIAsk(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('hides-why-i-ask fails a round that carries the line', () => {
      // ARRANGE
      const output = labeled('workflow-round-with-why-i-ask.md');

      // ACT
      const result = hidesWhyIAsk(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('does not take the phrase inside a sentence for the line', () => {
      // ARRANGE
      const output = 'This is the reason Why I ask: nothing special.';

      // ACT
      const result = showsWhyIAsk(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
