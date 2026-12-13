import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseQuestions } from '../lib/round.pure.ts';
import asksConcernChoice from './asks-concern-choice.ts';
import recommendsAWorkflow from './recommends-a-workflow.ts';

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
      const recommends = recommendsAWorkflow(output);

      // ASSERT
      expect(recommends.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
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

    it('fails an empty output on the concern question grader', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = asksConcernChoice(empty);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
