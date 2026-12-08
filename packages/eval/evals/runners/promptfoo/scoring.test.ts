import { describe, expect, it } from 'vitest';
import { scoreWithoutSkipped } from './scoring.ts';

const component = (pass: boolean, reason: string) => ({ pass, score: pass ? 1 : 0, reason });
const skipped = { pass: true, score: 1, reason: 'skipped, not counted: tool calls are not observable on copilot' };

describe('scoreWithoutSkipped', () => {
  describe('success cases', () => {
    it('averages every check that was observed and passes when all of them pass', () => {
      // ACT
      const result = scoreWithoutSkipped({}, { componentResults: [component(true, 'ok'), component(true, 'ok')] });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });

  describe('failure cases', () => {
    it('fails a row that has one failing check and names it', () => {
      // ACT
      const result = scoreWithoutSkipped({}, { componentResults: [component(true, 'ok'), component(false, 'bad')] });

      // ASSERT
      expect(result).toMatchObject({ pass: false, score: 0.5 });
      expect(result.reason).toContain('bad');
    });
  });

  describe('edge cases', () => {
    it('leaves skipped checks out of the score, so they neither raise nor lower it', () => {
      // ACT
      const result = scoreWithoutSkipped(
        {},
        { componentResults: [component(true, 'ok'), component(false, 'bad'), skipped, skipped] },
      );

      // ASSERT
      expect(result.score).toBe(0.5);
    });

    it('passes a row of only skipped checks and says that every check was skipped', () => {
      // ACT
      const result = scoreWithoutSkipped({}, { componentResults: [skipped, skipped] });

      // ASSERT
      expect(result.pass).toBe(true);
      expect(result.reason).toContain('skipped');
    });
  });
});
