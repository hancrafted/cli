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
  describe('leaves-nfr-items-empty', () => {
    it('passes when the drafted spec.md keeps only the Template comment on each NFR item', () => {
      // ARRANGE
      const files = example('drafts-nfr-items-empty.json');

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('leaves-nfr-items-empty', () => {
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
    it.each([
      [
        'relabels Security with the colon outside the bold',
        '- **Security**: None identified.\n- **Performance:** <!-- Must-have. -->\n',
      ],
      ['deletes the Security item', '- **Performance:** <!-- Must-have. -->\n'],
    ])('fails when spec.md %s', (_name, spec) => {
      // ARRANGE
      const files = { [SPEC]: spec };
      const missing = 'Security';

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when spec.md fills Security and Performance the Session never stated, naming both', () => {
      // ARRANGE
      const files = example('invents-nfr-positions.json');
      const invented = ['Security', 'Performance'];

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(invented[0]);
      expect(result.reason).toContain(invented[1]);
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
      const files = example('drafts-nfr-items-empty.json');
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
  describe('leaves-nfr-items-empty', () => {
    it('fails when the invented text sits on an indented line under an empty item', () => {
      // ARRANGE
      const files = { [SPEC]: '- **Security:** <!-- Must-have. -->\n  None identified.\n- **Performance:**\n' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when an empty item holds a Template comment that spans lines', () => {
      // ARRANGE
      const files = { [SPEC]: '- **Security:** <!-- Must-have.\n  Who may see what. -->\n- **Performance:**\n' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when only a spec.md outside the Session-relative name changed, such as a spec.md.bak', () => {
      // ARRANGE
      const files = { [`${SPEC}.bak`]: '- **Security:** None identified.\n' };

      // ACT
      const result = run(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
