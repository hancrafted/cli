import { describe, expect, it } from 'vitest';

import { auditRules } from '../audit.ts';
import type { FrontmatterConfig } from '../section.ts';

const SECTION: FrontmatterConfig = {
  rules: [
    { ruleId: 'index-files', intent: 'An index enumerates a directory', fileNames: ['index.md'] },
    {
      ruleId: 'research',
      intent: 'Research cites what it drew on',
      folders: ['docs/research/', 'docs/research/vendor/'],
      excludeFiles: [{ folders: ['docs/research/vendor/'] }],
    },
    {
      ruleId: 'everything',
      intent: 'The catch-all, written last',
      folders: ['docs/', 'docs/plain/', 'docs/research/', 'docs/research/vendor/'],
    },
    { ruleId: 'inert', intent: 'Reaches nothing in this corpus', folders: ['docs/nothing/'] },
  ],
};

const CORPUS: readonly string[] = [
  'docs/index.md',
  'docs/plain/notes.md',
  'docs/research/index.md',
  'docs/research/survey.md',
  'docs/research/vendor/upstream.md',
];

function counts(result: {
  rules: readonly {
    rule: { ruleId: string };
    won: number;
    shadowed: number;
    shadowedBy: readonly string[];
    excluded: number;
  }[];
}) {
  return result.rules.map((row) => ({
    ruleId: row.rule.ruleId,
    won: row.won,
    shadowed: row.shadowed,
    shadowedBy: row.shadowedBy,
    excluded: row.excluded,
  }));
}

describe('success cases', () => {
  describe('auditRules', () => {
    it('tallies the corpus against the literal axes, one row per rule in config order', () => {
      // ARRANGE
      const table = [
        { ruleId: 'index-files', won: 2, shadowed: 0, shadowedBy: [], excluded: 0 },
        { ruleId: 'research', won: 1, shadowed: 1, shadowedBy: ['index-files'], excluded: 1 },
        { ruleId: 'everything', won: 2, shadowed: 3, shadowedBy: ['index-files', 'research'], excluded: 0 },
        { ruleId: 'inert', won: 0, shadowed: 0, shadowedBy: [], excluded: 0 },
      ];
      // ACT
      const actual = counts(auditRules(CORPUS, SECTION));
      // ASSERT
      expect(actual).toEqual(table);
    });

    it('reports each selector with the axes it was written with and no others', () => {
      // ARRANGE
      const nameOnly = {
        ruleId: 'index-files',
        selector: { fileNames: ['index.md'] },
        intent: 'An index enumerates a directory',
      };
      const folderOnly = {
        ruleId: 'inert',
        selector: { folders: ['docs/nothing/'] },
        intent: 'Reaches nothing in this corpus',
      };
      // ACT
      const actual = auditRules(CORPUS, SECTION).rules.map((row) => row.rule);
      // ASSERT
      expect(actual).toContainEqual(nameOnly);
      expect(actual).toContainEqual(folderOnly);
    });
  });
});

describe('failure cases', () => {
  describe('auditRules', () => {
    it('still reports the rule that reached nothing, and it is the only silent one', () => {
      // ARRANGE
      const governedNothing = { ruleId: 'inert', won: 0, shadowed: 0, shadowedBy: [], excluded: 0 };
      // ACT
      const actual = counts(auditRules(CORPUS, SECTION)).filter((row) => row.won === 0 && row.shadowed === 0);
      // ASSERT
      expect(actual).toEqual([governedNothing]);
    });

    it('reports no rows when this Module has no section of its own', () => {
      // ARRANGE
      const noSection = undefined;
      // ACT
      const actual = auditRules(CORPUS, noSection);
      // ASSERT
      expect(actual.rules).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('auditRules', () => {
    it('keeps every row for an empty corpus, so the rules stay visible', () => {
      // ARRANGE
      const empty: readonly string[] = [];
      const ruleCount = SECTION.rules.length;
      const noRuleWon = [0, 0, 0, 0];
      // ACT
      const actual = auditRules(empty, SECTION);
      // ASSERT
      expect(actual.rules).toHaveLength(ruleCount ?? 0);
      expect(actual.rules.map((row) => row.won)).toEqual(noRuleWon);
    });

    it('normalises a decorated path before resolving it', () => {
      // ARRANGE
      const decorated = ['./docs/index.md'];
      const wonByIndexFiles = 1;
      // ACT
      const actual = auditRules(decorated, SECTION);
      // ASSERT
      expect(actual.rules[0].won).toBe(wonByIndexFiles);
    });

    it('counts a file no rule reached against no rule at all', () => {
      // ARRANGE
      const outsideDocs = ['README.md'];
      const nothingWon = 0;
      // ACT
      const actual = auditRules(outsideDocs, SECTION);
      // ASSERT
      expect(actual.rules.reduce((sum, row) => sum + row.won, nothingWon)).toBe(nothingWon);
    });
  });
});
