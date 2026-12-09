import { describe, expect, it } from 'vitest';
import grade from './last-line-contains.ts';

describe('last-line-contains', () => {
  describe('success cases', () => {
    it('passes when the last non-blank line holds the configured text', () => {
      // ARRANGE
      const output = 'first\nlast line with a mark 🧂\n\n';
      const config = { text: '🧂' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });

  describe('failure cases', () => {
    it('fails when only an earlier line holds the text, and names the last line', () => {
      // ARRANGE
      const output = 'mark 🧂\nlast line without it\n';
      const config = { text: '🧂' };
      const lastLine = 'last line without it';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(lastLine);
    });
  });

  describe('edge cases', () => {
    it('fails an empty output', () => {
      // ARRANGE
      const config = { text: '🧂' };

      // ACT
      const result = grade('', { config });

      // ASSERT
      expect(result).toMatchObject({ pass: false, score: 0 });
    });

    it('fails with a reason when the assertion sets no text', () => {
      // ARRANGE
      const needle = 'config.text';

      // ACT
      const result = grade('anything', {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(needle);
    });
  });
});
