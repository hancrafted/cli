import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = import.meta.dirname;
const read = (): string => readFileSync(path.join(folder, 'instructions.md'), 'utf8');
const example = (name: string): string => readFileSync(path.join(folder, 'examples', name), 'utf8');

describe('viewer-rating', () => {
  describe('success cases', () => {
    it('passes when it says how to open the viewer on the stored results', () => {
      // ARRANGE
      const opening = ['npm run evals:view', 'PROMPTFOO_CONFIG_DIR', 'evals/.promptfoo/db'];

      // ACT
      const text = read();

      // ASSERT
      for (const words of opening) expect(text).toContain(words);
    });

    it('passes when it names the three things a rating holds and where it lands', () => {
      // ARRANGE
      const ratingWords = ['Pass', 'Fail', 'score', 'comment', 'promptfoo.db', 'human'];

      // ACT
      const text = read();

      // ASSERT
      for (const word of ratingWords) expect(text).toContain(word);
    });

    it('passes when the example comment a reviewer writes gives the verdict and quotes the deciding words', () => {
      // ARRANGE
      const verdictFirst = /^(Pass|Fail)\./;
      const quotedWords = /"[^"]+"/;

      // ACT
      const comment = example('a-rating-comment.md');

      // ASSERT
      expect(comment).toMatch(verdictFirst);
      expect(comment).toMatch(quotedWords);
    });
  });

  describe('failure cases', () => {
    it('fails when it tells a reviewer to change the stored results by hand', () => {
      // ARRANGE
      const handEdit = example('a-hand-edit.md');

      // ACT
      const text = read();

      // ASSERT
      expect(handEdit).toMatch(/edit results\.json/i);
      expect(text).not.toMatch(/edit results\.json/i);
      expect(text).not.toContain('results.json');
    });
  });

  describe('edge cases', () => {
    it('passes when each page it links to exists', () => {
      // ARRANGE
      const relativeLink = /\]\((?!https?:)([^)#]+)\)/g;

      // ACT
      const links = [...read().matchAll(relativeLink)].map((match) => match[1] ?? '');

      // ASSERT
      for (const link of links) expect(() => readFileSync(path.join(folder, link), 'utf8')).not.toThrow();
    });
  });
});
