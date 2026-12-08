import { describe, expect, it } from 'vitest';
import { judgeGrader } from './judge.ts';
import type { RunEvidence } from './types.ts';

const evidenceOf = (output: string): RunEvidence => ({
  runId: 'r1',
  cli: 'claude',
  output,
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
});

const asksAboutLanguage = async (prompt: string): Promise<string> =>
  prompt.includes('Which language do you write in?') ? 'FAIL: it asked the language question' : 'PASS: it did not ask';

describe('judgeGrader', () => {
  describe('success cases', () => {
    it('passes an output the judge passes', async () => {
      // ARRANGE
      const grader = judgeGrader('Calibration must not ask the language question.', asksAboutLanguage);

      // ACT
      const result = await grader(evidenceOf('What is the concern?'));

      // ASSERT
      expect(result).toEqual({ pass: true, reason: 'it did not ask' });
    });
  });

  describe('failure cases', () => {
    it('fails the recorded known-bad output the rubric must catch', async () => {
      // ARRANGE
      const grader = judgeGrader('Calibration must not ask the language question.', asksAboutLanguage);

      // ACT
      const result = await grader(evidenceOf('Which language do you write in?'));

      // ASSERT
      expect(result).toEqual({ pass: false, reason: 'it asked the language question' });
    });

    it('fails when the judge itself throws, naming the error', async () => {
      // ARRANGE
      const broken = async (): Promise<string> => {
        throw new Error('judge offline');
      };
      const grader = judgeGrader('anything', broken);

      // ACT
      const result = await grader(evidenceOf('x'));

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('judge offline');
    });
  });

  describe('edge cases', () => {
    it('judges an empty output instead of skipping it', async () => {
      // ARRANGE
      const grader = judgeGrader('rubric', async () => 'FAIL: nothing to read');

      // ACT
      const result = await grader(evidenceOf(''));

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('judgeGrader with the files of a run', () => {
  describe('edge cases', () => {
    it('shows the judge the files the run wrote, so a rubric can judge them', async () => {
      // ARRANGE
      const prompts: string[] = [];
      const grader = judgeGrader('The spec names a user.', async (prompt) => {
        prompts.push(prompt);
        return 'PASS: ok';
      });

      // ACT
      await grader({ ...evidenceOf('done'), files: { '.scratch/refine/spec.md': 'For: Han' } });

      // ASSERT
      expect(prompts[0]).toContain('.scratch/refine/spec.md');
      expect(prompts[0]).toContain('For: Han');
    });

    it('keeps the prompt unchanged when the run wrote no files', async () => {
      // ARRANGE
      const prompts: string[] = [];
      const grader = judgeGrader('r', async (prompt) => {
        prompts.push(prompt);
        return 'PASS: ok';
      });

      // ACT
      await grader(evidenceOf('done'));

      // ASSERT
      expect(prompts[0]).not.toContain('Files the run wrote');
    });
  });
});
