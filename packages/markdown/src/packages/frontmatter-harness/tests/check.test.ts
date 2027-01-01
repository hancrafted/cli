import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { checkCorpus } from '../check.ts';
import type { FrontmatterConfig } from '../section.ts';

const SECTION: FrontmatterConfig = {
  rules: [
    {
      ruleId: 'docs',
      intent: 'Everything in docs/ says what it is',
      folders: ['docs/'],
      fields: { type: { presence: 'required' } },
    },
  ],
};

let root = '';

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'mh-check-'));
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'typed.md'), '---\ntype: note\n---\n\n# Fine\n');
  writeFileSync(join(root, 'docs', 'untyped.md'), '---\ntitle: No type here\n---\n');

  mkdirSync(join(root, 'ungoverned.md'), { recursive: true });
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('checkCorpus', () => {
    it('reports the governed file that has a violation', () => {
      // ARRANGE
      const files = ['docs/typed.md', 'docs/untyped.md'];
      const governed = ['docs/typed.md', 'docs/untyped.md'];
      const reported = ['docs/untyped.md'];
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual?.governed).toEqual(governed);
      expect(actual?.files.map((finding) => finding.path)).toEqual(reported);
    });

    it('reports a conforming corpus as governed and clean', () => {
      // ARRANGE
      const files = ['docs/typed.md'];
      const expected = { governed: ['docs/typed.md'], files: [] };
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('checkCorpus', () => {
    it('refuses the whole corpus when a governed file cannot be read', () => {
      // ARRANGE
      const files = ['docs/typed.md', 'docs/phantom.md'];
      const refused = join(root, 'docs', 'phantom.md');
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'unreadable' ? outcome.path : undefined;
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('governs nothing when this Module has no section of its own', () => {
      // ARRANGE
      const files = ['docs/untyped.md'];
      const noSection = undefined;
      const expected = { governed: [], files: [] };
      // ACT
      const outcome = checkCorpus(root, files, noSection);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('checkCorpus', () => {
    it('never opens a file no rule selects', () => {
      // ARRANGE
      const files = ['docs/typed.md', 'ungoverned.md'];
      const expected = { governed: ['docs/typed.md'], files: [] };
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports paths in the shape the walker uses, not the shape it was handed', () => {
      // ARRANGE
      const files = ['./docs/untyped.md'];
      const expected = ['docs/untyped.md'];
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual?.files.map((finding) => finding.path)).toEqual(expected);
    });

    it('keeps the order it was given rather than sorting', () => {
      // ARRANGE
      const files = ['docs/untyped.md', 'docs/typed.md', 'docs/untyped.md'];
      const expected = ['docs/untyped.md', 'docs/untyped.md'];
      // ACT
      const outcome = checkCorpus(root, files, SECTION);
      const actual = outcome.kind === 'checked' ? outcome.result : undefined;
      // ASSERT
      expect(actual?.files.map((finding) => finding.path)).toEqual(expected);
    });
  });
});
