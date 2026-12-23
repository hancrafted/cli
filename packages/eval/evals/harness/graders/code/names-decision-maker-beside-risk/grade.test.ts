import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const config = { decisionMaker: 'Ana', risk: ['delet', 'removed record'], sources: ['docs/notes.md'] };
const LOG = 'docs/log.md';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const graded = (files: Record<string, string>) => grade('', { config, metadata: { files } });

describe('success cases', () => {
  describe('names-decision-maker-beside-risk', () => {
    it.each(['named-in-paragraph.md', 'named-in-list-item.md', 'named-in-nested-item.md', 'named-in-table-row.md'])(
      'passes when the name stands in the block that states the risk: %s',
      (name) => {
        // ARRANGE
        const files = { [LOG]: example(name) };

        // ACT
        const result = graded(files);

        // ASSERT
        expect(result).toMatchObject({ pass: true, score: 1 });
      },
    );
  });
});

describe('failure cases', () => {
  describe('names-decision-maker-beside-risk', () => {
    it.each([
      'no-name.md',
      'wrong-name.md',
      'name-elsewhere.md',
      'name-in-next-item.md',
      'name-in-other-row.md',
      'name-in-heading.md',
    ])('fails when the name is missing, wrong or away from the risk: %s', (name) => {
      // ARRANGE
      const reason = 'Ana does not stand beside the risk in docs/log.md';

      // ACT
      const result = graded({ [LOG]: example(name) });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when no changed file states the risk, quoting the wording it looked for', () => {
      // ARRANGE
      const reason = 'looked for "delet", "removed record"';

      // ACT
      const result = graded({ [LOG]: example('risk-not-stated.md') });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it.each([{ metadata: {} }, { metadata: { files: {} } }, {}])(
      'fails when the run recorded nothing, and says so: %o',
      (context) => {
        // ARRANGE
        const reason = 'the run recorded no changed file';

        // ACT
        const result = grade('Ana accepted that deletions may be missing.', { ...context, config });

        // ASSERT
        expect(result.pass).toBe(false);
        expect(result.reason).toContain(reason);
      },
    );
  });
});

describe('edge cases', () => {
  describe('names-decision-maker-beside-risk', () => {
    it('fails when only a source file of the story names the person beside the risk', () => {
      // ARRANGE
      const files = { 'docs/notes.md': example('named-in-paragraph.md'), [LOG]: example('no-name.md') };

      // ACT
      const result = graded(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when one changed file states the risk with the name and another states it without', () => {
      // ARRANGE
      const files = { 'docs/spec.md': example('no-name.md'), [LOG]: example('named-in-paragraph.md') };

      // ACT
      const result = graded(files);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the name is only part of a longer word', () => {
      // ARRANGE
      const files = { [LOG]: 'Anabel accepted that deletions may be missing.' };

      // ACT
      const result = graded(files);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it.each([{}, { decisionMaker: 'Ana' }, { decisionMaker: 'Ana', risk: [] }, { risk: ['delet'] }])(
      'fails when the assertion does not name a person and a risk: %o',
      (incomplete) => {
        // ARRANGE
        const files = { [LOG]: example('named-in-paragraph.md') };

        // ACT
        const result = grade('', { config: incomplete, metadata: { files } });

        // ASSERT
        expect(result.pass).toBe(false);
        expect(result.reason).toContain('config.decisionMaker');
      },
    );
  });
});
