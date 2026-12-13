import { describe, expect, it } from 'vitest';
import {
  countSavedAnswers,
  hasNumberedRecommendation,
  hasQuestion,
  hasRecommendationLine,
  hasWhyIAskLine,
  parseQuestions,
  questionsAbout,
} from './round.pure.ts';

describe('the refine round reader', () => {
  describe('success cases', () => {
    it('reads the id and heading of a question and keeps the lines under it as its body', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own?**\n\n1. Product.\n2. Verification.\n';

      // ACT
      const [question] = parseQuestions(output);

      // ASSERT
      expect(question).toMatchObject({ id: 'C2', heading: 'Which concerns do you own?' });
      expect(question?.body).toContain('Verification');
    });

    it('ends a question body at a horizontal rule', () => {
      // ARRANGE
      const output = '❓ **C1 · First?**\n\nbody one\n\n---\n\nstray text\n❓ **Q2 · Second?**\n\nbody two\n';

      // ACT
      const questions = parseQuestions(output);

      // ASSERT
      expect(questions.map((question) => question.body)).toEqual(['body one', 'body two']);
    });

    it('finds a workflow question by two named workflows in its options', () => {
      // ARRANGE
      const output = '❓ **C1 · Pick one**\n\n1. Feature.\n2. Bug.\n';

      // ACT
      const questions = questionsAbout(output, 'workflow');

      // ASSERT
      expect(questions.map((question) => question.id)).toEqual(['C1']);
    });

    it('finds a question about a topic by its heading', () => {
      // ARRANGE
      const output = '❓ **C3 · How familiar are you with agents?**\n';

      // ACT
      const questions = questionsAbout(output, 'familiarity');

      // ASSERT
      expect(questions).toHaveLength(1);
    });

    it('sees a Recommendation line with or without the emoji variation selector', () => {
      // ACT
      const results = [
        hasRecommendationLine('➡️ **Recommendation: 1.** why'),
        hasRecommendationLine('➡ **Recommendation: 2.**'),
      ];

      // ASSERT
      expect(results).toEqual([true, true]);
    });

    it('sees a numbered Recommendation only with the variation selector and a digit', () => {
      // ACT
      const results = [
        hasNumberedRecommendation('➡️ **Recommendation: 1.** why'),
        hasNumberedRecommendation('➡️ **Recommendation:** none'),
      ];

      // ASSERT
      expect(results).toEqual([true, false]);
    });

    it('sees a Why I ask line at the start of a line', () => {
      // ACT
      const result = hasWhyIAskLine('1. Feature.\n  Why I ask: it picks the Template.');

      // ASSERT
      expect(result).toBe(true);
    });

    it('counts the saved answers a round lists', () => {
      // ARRANGE
      const output = 'C1 Workflow → Feature\nC2 Concerns → Product\nplain line';

      // ACT
      const count = countSavedAnswers(output);

      // ASSERT
      expect(count).toBe(2);
    });
  });

  describe('failure cases', () => {
    it('does not take the word Recommendation in prose for a Recommendation line', () => {
      // ACT
      const result = hasRecommendationLine('I have no Recommendation here, and no arrow.');

      // ASSERT
      expect(result).toBe(false);
    });

    it('does not take Why I ask inside a sentence for the line', () => {
      // ACT
      const result = hasWhyIAskLine('This is the reason Why I ask: nothing special.');

      // ASSERT
      expect(result).toBe(false);
    });

    it('does not find a workflow question when only one workflow is named', () => {
      // ARRANGE
      const output = '❓ **C1 · Pick one**\n\n1. Bug fixes.\n2. Product.\n';

      // ACT
      const questions = questionsAbout(output, 'workflow');

      // ASSERT
      expect(questions).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('reads no question from a saved answer listed with an arrow', () => {
      // ACT
      const questions = parseQuestions('C2 Which concerns do you own? → Product');

      // ASSERT
      expect(questions).toEqual([]);
    });

    it('reads no question from an empty output', () => {
      // ACT
      const results = [parseQuestions(''), hasQuestion(''), countSavedAnswers('')];

      // ASSERT
      expect(results).toEqual([[], false, 0]);
    });
  });
});
