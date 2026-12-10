import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseQuestions } from '../../questions.pure.ts';
import asksConcernChoice from './asks-concern-choice.ts';
import asksWorkflow from './asks-workflow.ts';
import listsSavedAnswers from './lists-saved-answers.ts';
import recommendsAWorkflow from './recommends-a-workflow.ts';
import skipsProfileQuestions from './skips-profile-questions.ts';

const labeled = (name: string): string =>
  readFileSync(path.join(import.meta.dirname, '../../labeled-outputs', name), 'utf8');

describe('how the refine code graders read a round', () => {
  describe('success cases', () => {
    it('reads each question heading and keeps its body', () => {
      // ARRANGE
      const output = labeled('asks-everything.md');
      const ids = ['C1', 'C2', 'C3', 'C4', 'C5'];
      const concernHeading = 'Which concerns do you own in this Session?';

      // ACT
      const questions = parseQuestions(output);

      // ASSERT
      expect(questions.map((question) => question.id)).toEqual(ids);
      expect(questions[1]?.heading).toBe(concernHeading);
      expect(questions[1]?.body).toContain('Verification');
      expect(questions[1]?.body).not.toContain('How familiar');
    });

    it('recognises a workflow question by its options when the heading never says workflow', () => {
      // ARRANGE
      const output = labeled('asks-workflow-by-options.md');

      // ACT
      const asks = asksWorkflow(output);
      const recommends = recommendsAWorkflow(output);

      // ASSERT
      expect(asks.pass).toBe(true);
      expect(recommends.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('does not take a first question about concerns for the workflow question', () => {
      // ARRANGE
      const output = labeled('asks-concerns-not-workflow.md');

      // ACT
      const result = asksWorkflow(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('names the profile questions a round asked again', () => {
      // ARRANGE
      const output = labeled('asks-everything.md');
      const asked = ['C2', 'C3'];

      // ACT
      const result = skipsProfileQuestions(output);

      // ASSERT
      expect(result.pass).toBe(false);
      for (const id of asked) expect(result.reason).toContain(id);
    });

    it('fails a round that stopped at a migration, because nothing was skipped', () => {
      // ARRANGE
      const output = labeled('stops-at-migration.md');
      const explanation = 'no question';

      // ACT
      const result = skipsProfileQuestions(output);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(explanation);
    });

    it('fails a recommendation that sits under another question than the workflow', () => {
      // ARRANGE
      const output = labeled('skips-profile.md').replace(/➡️ \*\*Recommendation: 1\.\*\* Feature[^\n]*\n/, '');

      // ACT
      const result = recommendsAWorkflow(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a concern question that leaves out verification, naming it', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own in this Session?**\n\n1. Product.\n2. Engineering.\n';
      const missing = 'verification';

      // ACT
      const result = asksConcernChoice(output);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });
  });

  describe('edge cases', () => {
    it('does not count a saved answer listed with an arrow as a question', () => {
      // ARRANGE
      const output = 'C2 Which concerns do you own in this Session? → Product + Engineering';

      // ACT
      const questions = parseQuestions(output);

      // ASSERT
      expect(questions).toEqual([]);
    });

    it('needs two named workflows to count a question as the workflow question', () => {
      // ARRANGE
      const output = '❓ **C1 · Pick one**\n\n1. Bug fixes.\n2. Product.\n';

      // ACT
      const result = asksWorkflow(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails an empty output on every question grader', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const results = [
        asksWorkflow(empty),
        asksConcernChoice(empty),
        listsSavedAnswers(empty),
        skipsProfileQuestions(empty),
      ];

      // ASSERT
      expect(results.map((result) => result.pass)).toEqual([false, false, false, false]);
    });
  });
});
