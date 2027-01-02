import { describe, expect, it } from 'vitest';

import { parseDocument } from '../../../foundation/read-corpus.ts';
import type { FrontmatterRule } from '../../section.ts';
import { violationsForFile } from './file-verdict.pure';

const frontmatterOf = (text: string) => parseDocument(text).frontmatter;

const PLAIN: FrontmatterRule = {
  ruleId: 'plain',
  intent: 'Everything under plain/ still has to say what it is',
  folders: ['docs/plain/'],
  fields: { type: { presence: 'required' } },
};

const INDEX: FrontmatterRule = {
  ruleId: 'index-files',
  intent: 'An index enumerates a directory, and carries no frontmatter',
  fileNames: ['index.md'],
  frontmatter: 'forbidden',
};

describe('success cases', () => {
  describe('one file verdict', () => {
    it('reports nothing for a file that satisfies its rule', () => {
      // ARRANGE
      const file = '---\ntype: plain\n---\n\n# Notes\n';
      const clean: readonly unknown[] = [];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), PLAIN);
      // ASSERT
      expect(actual).toEqual(clean);
    });

    it('reports nothing when a forbidding rule meets a file with no frontmatter', () => {
      // ARRANGE
      const file = '# Conformance cases\n\nNo frontmatter, so the rule is satisfied.\n';
      const clean: readonly unknown[] = [];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), INDEX);
      // ASSERT
      expect(actual).toEqual(clean);
    });
  });
});

describe('failure cases', () => {
  describe('one file verdict', () => {
    it('reports a forbidden block by its top-level keys', () => {
      // ARRANGE
      const file = '---\ntype: research\ndescription: An index that carries frontmatter.\n---\n';
      const expected = [
        {
          field: null,
          value: { keys: ['type', 'description'] },
          violation: 'FRONTMATTER__FORBIDDEN',
          requirement: { frontmatter: 'forbidden' },
        },
      ];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), INDEX);
      // ASSERT
      expect(actual).toStrictEqual(expected);
    });

    it('reports an unparseable block ALONE under a constraining rule', () => {
      // ARRANGE
      const file = '---\ntype: plain\ntags: [okf, provenance\n---\n';
      const expected = [{ field: null, violation: 'FRONTMATTER__UNPARSEABLE' }];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), PLAIN);
      // ASSERT
      expect(actual).toStrictEqual(expected);
    });

    it('reports a broken block under a forbidding rule with its value key omitted', () => {
      // ARRANGE
      const file = '---\ntype: plain\n  title: indented under a scalar\n---\n';
      const expected = [
        { field: null, violation: 'FRONTMATTER__FORBIDDEN', requirement: { frontmatter: 'forbidden' } },
      ];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), INDEX);
      // ASSERT
      expect(actual).toStrictEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('one file verdict', () => {
    it('fires presence on a file that never opened a block', () => {
      // ARRANGE
      const file = '# Notes that never opened a block\n\nProse only.\n';
      const expected = ['FRONTMATTER__MISSING_REQUIRED_FIELD'];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), PLAIN).map((found) => found.violation);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('treats an immediately closed fence as a block with no keys', () => {
      // ARRANGE
      const file = '---\n---\n\n# Plain documents\n';
      const expected = [
        {
          field: null,
          value: { keys: [] },
          violation: 'FRONTMATTER__FORBIDDEN',
          requirement: { frontmatter: 'forbidden' },
        },
      ];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), INDEX);
      // ASSERT
      expect(actual).toStrictEqual(expected);
    });

    it('fires presence rather than skipping on an immediately closed fence', () => {
      // ARRANGE
      const file = '---\n---\n';
      const expected = ['FRONTMATTER__MISSING_REQUIRED_FIELD'];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), PLAIN).map((found) => found.violation);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('orders fields first, then cross-field, then unknown keys', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ruleId: 'everything',
        intent: 'A rule that breaks in all three tiers at once',
        folders: ['docs/'],
        unknownFields: 'forbidden',
        allOf: ['title', 'description'],
        fields: { type: { presence: 'required' }, slug: { pattern: '^[a-z]+$', intent: 'lowercase' } },
      };
      const file = '---\nslug: NOT_LOWER\nstray: 1\n---\n';
      const expected = [
        'FRONTMATTER__MISSING_REQUIRED_FIELD',
        'FRONTMATTER__PATTERN_MISMATCH',
        'FRONTMATTER__ALL_OF_UNSATISFIED',
        'FRONTMATTER__UNKNOWN_KEY_FORBIDDEN',
      ];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), rule).map((found) => found.violation);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps field findings in the config own declaration order', () => {
      // ARRANGE
      const rule: FrontmatterRule = {
        ruleId: 'datasets',
        intent: 'A dataset card says who fetched it, when, and where it came from',
        folders: ['docs/datasets/'],
        fields: {
          'retrieved.by': { presence: 'required', format: 'actor' },
          'retrieved.at': { presence: 'required', format: 'datetime' },
          origin: { presence: 'required', format: 'uri' },
        },
      };
      const file =
        '---\norigin: s3://bucket/quarterly usage.parquet\nretrieved:\n  by: human/hancrafted\n  at: 2026-08-24\n---\n';
      const expected = ['retrieved.by', 'retrieved.at', 'origin'];
      // ACT
      const actual = violationsForFile(frontmatterOf(file), rule).map((found) =>
        'field' in found ? found.field : undefined,
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
