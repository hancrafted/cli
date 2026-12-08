import { describe, expect, it } from 'vitest';
import { judgePrompt, parseVerdict } from './verdict.pure.ts';

describe('judge verdicts', () => {
  describe('success cases', () => {
    it('reads PASS with its reason', () => {
      // ARRANGE
      const reply = 'PASS: it skipped the language question';

      // ACT
      const result = parseVerdict(reply);

      // ASSERT
      expect(result).toEqual({ pass: true, reason: 'it skipped the language question' });
    });

    it('reads FAIL with its reason on the last verdict line', () => {
      // ARRANGE
      const reply = 'Thinking about it.\nFAIL: it asked the language question again';

      // ACT
      const result = parseVerdict(reply);

      // ASSERT
      expect(result).toEqual({ pass: false, reason: 'it asked the language question again' });
    });

    it('puts the rubric and the output in the prompt', () => {
      // ARRANGE
      const rubric = 'Calibration skips answered questions.';

      // ACT
      const prompt = judgePrompt(rubric, 'the agent said hello');

      // ASSERT
      expect(prompt).toContain(rubric);
      expect(prompt).toContain('the agent said hello');
    });
  });

  describe('failure cases', () => {
    it('fails a reply with no verdict line, so a rambling judge never passes', () => {
      // ARRANGE
      const reply = 'I think it looks fine.';

      // ACT
      const result = parseVerdict(reply);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no verdict');
    });
  });

  describe('edge cases', () => {
    it('is case-insensitive and tolerates markdown bold around the verdict', () => {
      // ARRANGE
      const reply = '**Pass**: fine';

      // ACT
      const result = parseVerdict(reply);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('takes the last verdict when the judge changes its mind', () => {
      // ARRANGE
      const reply = 'PASS: first\nFAIL: on reflection, no';

      // ACT
      const result = parseVerdict(reply);

      // ASSERT
      expect(result).toEqual({ pass: false, reason: 'on reflection, no' });
    });
  });
});
