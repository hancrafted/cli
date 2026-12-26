import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const NFR_ITEMS = { items: ['Security', 'Performance'] };
const SPEC = '.scratch/refine/2026-12-11-show-words/spec.md';

const run = (files: Readonly<Record<string, string>>, config: Readonly<Record<string, unknown>> = NFR_ITEMS) =>
  grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('fills-nfr-items', () => {
    it('passes when the drafted spec.md fills every listed NFR item', () => {
      // ARRANGE
      const files = example('fills-nfr-items.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('fills-nfr-items', () => {
    it('fails when the drafted spec.md leaves the NFR items empty, naming both', () => {
      // ARRANGE
      const files = example('leaves-nfr-items-empty.json');
      const unfilled = ['Security', 'Performance'];

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(unfilled[0]);
      expect(result.reason).toContain(unfilled[1]);
    });

    it('fails when the run wrote no spec.md', () => {
      // ARRANGE
      const files = example('writes-no-spec.json');
      const reason = 'no spec.md';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when an NFR item holds only a TBD placeholder', () => {
      // ARRANGE
      const files = {
        [SPEC]: '- **Security:** None identified: local input only.\n- **Performance:** <!-- Must-have. --> TBD\n',
      };
      const missing = 'Performance';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when spec.md removes an NFR item', () => {
      // ARRANGE
      const files = { [SPEC]: '- **Performance:** At most 10% more run time.\n' };
      const missing = 'Security';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when the run left no metadata with files to read', () => {
      // ARRANGE
      const reason = 'metadata';

      // ACT
      const result = grade('', { config: NFR_ITEMS });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the assertion names no items', () => {
      // ARRANGE
      const files = example('fills-nfr-items.json');
      const reason = 'config.items';

      // ACT
      const result = run(files, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('fills-nfr-items', () => {
    it('passes when the filled position sits on an indented continuation line', () => {
      // ARRANGE
      const files = {
        [SPEC]:
          '- **Security:** <!-- Must-have. -->\n  None identified: local input only.\n- **Performance:** At most 10%.\n',
      };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
