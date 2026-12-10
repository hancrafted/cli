import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sharedPart = path.join(import.meta.dirname, 'viewer-rating.md');
const read = (): string => readFileSync(sharedPart, 'utf8');

describe('the shared human grader contract (AC-5, human)', () => {
  describe('success cases', () => {
    it('exists beside the code and LLM-judge graders', () => {
      // ASSERT
      expect(existsSync(sharedPart)).toBe(true);
    });

    it('says how to open the viewer on the stored results', () => {
      // ACT
      const text = read();

      // ASSERT
      expect(text).toContain('npm run evals:view');
      expect(text).toContain('PROMPTFOO_CONFIG_DIR');
      expect(text).toContain('evals/.promptfoo/db');
    });

    it('names the three things a rating holds and where it lands', () => {
      // ACT
      const text = read();

      // ASSERT
      for (const word of ['Pass', 'Fail', 'score', 'comment', 'promptfoo.db', 'human']) expect(text).toContain(word);
    });
  });

  describe('failure cases', () => {
    it('does not tell a reviewer to change the stored results by hand', () => {
      // ACT
      const text = read();

      // ASSERT
      expect(text).not.toMatch(/edit results\.json/i);
      expect(text).not.toContain('results.json');
    });
  });
});
