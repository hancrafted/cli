import { describe, expect, it } from 'vitest';

import { parseDocument } from '../../../foundation/read-corpus.ts';
import type { FrontmatterRule } from '../../section.ts';
import { moduleCheckFor } from './check-result.pure';

const frontmatterOf = (text: string) => parseDocument(text).frontmatter;

const PLAIN: FrontmatterRule = {
  ruleId: 'plain',
  intent: 'Everything under plain/ still has to say what it is',
  folders: ['docs/plain/'],
  fields: { type: { presence: 'required' } },
};

const CONFORMING = '---\ntype: plain\n---\n';
const UNTYPED = '---\ntitle: No type here\n---\n';

describe('success cases', () => {
  describe("one Module's corpus check", () => {
    it('reports an all-conforming corpus as governed but clean', () => {
      // ARRANGE
      const sources = [{ path: 'docs/plain/notes.md', rule: PLAIN, frontmatter: frontmatterOf(CONFORMING) }];
      const expected = { governed: ['docs/plain/notes.md'], files: [] };
      // ACT
      const actual = moduleCheckFor(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('carries the winning rule id and its intent on the finding', () => {
      // ARRANGE
      const sources = [{ path: 'docs/plain/untyped.md', rule: PLAIN, frontmatter: frontmatterOf(UNTYPED) }];
      const expected = { ruleId: 'plain', ruleIntent: 'Everything under plain/ still has to say what it is' };
      // ACT
      const [finding] = moduleCheckFor(sources).files;
      // ASSERT
      expect({ ruleId: finding.ruleId, ruleIntent: finding.ruleIntent }).toEqual(expected);
    });

    it('names no Module, leaving that to the descriptor at composition', () => {
      // ARRANGE
      const sources = [{ path: 'docs/plain/untyped.md', rule: PLAIN, frontmatter: frontmatterOf(UNTYPED) }];
      const expected = ['path', 'ruleId', 'ruleIntent', 'violations'];
      // ACT
      const [finding] = moduleCheckFor(sources).files;
      // ASSERT
      expect(Object.keys(finding)).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe("one Module's corpus check", () => {
    it('lists only the files carrying a violation, in the order given', () => {
      // ARRANGE
      const sources = [
        { path: 'docs/plain/untyped.md', rule: PLAIN, frontmatter: frontmatterOf(UNTYPED) },
        { path: 'docs/plain/notes.md', rule: PLAIN, frontmatter: frontmatterOf(CONFORMING) },
        { path: 'docs/plain/empty.md', rule: PLAIN, frontmatter: frontmatterOf('---\ntype:\n---\n') },
      ];
      const expected = ['docs/plain/untyped.md', 'docs/plain/empty.md'];
      // ACT
      const actual = moduleCheckFor(sources).files.map((finding) => finding.path);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports the whole governed list, not only the part it found something in', () => {
      // ARRANGE
      const sources = [
        { path: 'docs/plain/a.md', rule: PLAIN, frontmatter: frontmatterOf(UNTYPED) },
        { path: 'docs/plain/notes.md', rule: PLAIN, frontmatter: frontmatterOf(CONFORMING) },
        { path: 'docs/plain/b.md', rule: PLAIN, frontmatter: frontmatterOf(UNTYPED) },
      ];
      const governed = ['docs/plain/a.md', 'docs/plain/notes.md', 'docs/plain/b.md'];
      const found = ['docs/plain/a.md', 'docs/plain/b.md'];
      // ACT
      const actual = moduleCheckFor(sources);
      // ASSERT
      expect(actual.governed).toEqual(governed);
      expect(actual.files.map((finding) => finding.path)).toEqual(found);
    });
  });
});

describe('edge cases', () => {
  describe("one Module's corpus check", () => {
    it('keeps every finding about one file in one block', () => {
      // ARRANGE
      const reference: FrontmatterRule = {
        ruleId: 'reference',
        intent: 'Reference pages say how far they can be trusted',
        folders: ['docs/reference/'],
        unknownFields: 'forbidden',
        fields: {
          status: { allowed: [{ value: 'stable' }] },
          slug: { pattern: '^[a-z]+$', intent: 'lowercase words' },
        },
      };
      const text = '---\nstatus: retired\nslug: Legacy_Reference\nreviewedBy: nobody\n---\n';
      const sources = [{ path: 'docs/reference/legacy.md', rule: reference, frontmatter: frontmatterOf(text) }];
      const findings = 1;
      const violations = 3;
      // ACT
      const actual = moduleCheckFor(sources);
      // ASSERT
      expect(actual.files).toHaveLength(findings);
      expect(actual.files[0]?.violations).toHaveLength(violations);
    });

    it('reports an empty corpus as nothing governed and nothing found', () => {
      // ARRANGE
      const expected = { governed: [], files: [] };
      // ACT
      const actual = moduleCheckFor([]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
