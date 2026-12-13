import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = import.meta.dirname;
const read = (): string => readFileSync(path.join(folder, 'instructions.md'), 'utf8');
const example = (name: string): string => readFileSync(path.join(folder, 'examples', name), 'utf8');

describe('viewer-rating', () => {
  describe('success cases', () => {
    it('passes when it says how to open the viewer on the stored results', () => {
      // ACT
      const text = read();

      // ASSERT
      expect(text).toContain('npm run evals:view');
      expect(text).toContain('PROMPTFOO_CONFIG_DIR');
      expect(text).toContain('evals/.promptfoo/db');
    });

    it('passes when it names the three things a rating holds and where it lands', () => {
      // ACT
      const text = read();

      // ASSERT
      for (const word of ['Pass', 'Fail', 'score', 'comment', 'promptfoo.db', 'human']) expect(text).toContain(word);
    });

    it('passes when the example comment a reviewer writes gives the verdict and quotes the deciding words', () => {
      // ARRANGE
      const comment = example('a-rating-comment.md');

      // ASSERT
      expect(comment).toMatch(/^(Pass|Fail)\./);
      expect(comment).toMatch(/"[^"]+"/);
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
      // ACT
      const links = [...read().matchAll(/\]\((?!https?:)([^)#]+)\)/g)].map((match) => match[1] ?? '');

      // ASSERT
      for (const link of links) expect(() => readFileSync(path.join(folder, link), 'utf8')).not.toThrow();
    });
  });
});
