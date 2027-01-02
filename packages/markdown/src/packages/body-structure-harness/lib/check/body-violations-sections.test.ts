import { describe, expect, it } from 'vitest';

import type { BodyStructureRule, HeadingEntry } from '../../section.ts';
import { bodyViolations } from './body-violations.pure.ts';

const undefinedHeading = (level: number, content: string) => ({
  violation: 'BODY_STRUCTURE__HEADING_UNDEFINED',
  level,
  content,
  requirement: { unknownHeadings: 'forbidden' },
});

const check = (fields: Partial<BodyStructureRule>, body: string) =>
  bodyViolations({ ruleId: 'r', intent: 'A test Rule.', folders: ['docs/'], ...fields }, body);

const codesOf = (violations: readonly { violation: string }[]) => violations.map(({ violation }) => violation);

const RELEASE_CHANGES: readonly HeadingEntry[] = ['Added', 'Changed', 'Fixed'].map((title) => ({
  purpose: 'heading',
  level: 3,
  presence: 'optional',
  allowed: [{ value: title }],
}));

const RELEASES: HeadingEntry = {
  purpose: 'enumeration',
  level: 2,
  pattern: '^\\[',
  minCount: 1,
  headings: RELEASE_CHANGES,
};

const CHANGELOG: readonly HeadingEntry[] = [
  { purpose: 'heading', level: 1, allowed: [{ value: 'Changelog' }] },
  RELEASES,
];

const CONTEXT: HeadingEntry = { purpose: 'heading', level: 2, pattern: '^Context$', mayHold: ['prose'] };

const STEP: HeadingEntry = {
  purpose: 'enumeration',
  level: 3,
  pattern: '^[0-9]+\\. ',
  minCount: 1,
  mayHold: ['ordered-list'],
};

const contentOf = (violations: ReturnType<typeof bodyViolations>) =>
  violations.flatMap((violation) =>
    violation.violation === 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED'
      ? [[violation.entry, violation.content, violation.kind, violation.found]]
      : [],
  );

describe('success cases', () => {
  describe('bodyViolations: nested spines and allowed titles', () => {
    it('walks a nested list once per release, so each release may list its changes in order afresh', () => {
      // ARRANGE
      const body = '# Changelog\n\n## [2.0.0]\n\n### Added\n\n### Fixed\n\n## [1.0.0]\n\n### Added\n\n### Changed\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ unknownHeadings: 'forbidden', headings: CHANGELOG }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('matches an allowed title by whole, case-sensitive equality and never by search', () => {
      // ARRANGE
      const title: HeadingEntry = { purpose: 'heading', level: 1, allowed: [{ value: 'Notes' }, { value: 'Journal' }] };
      const expected = [[], ['BODY_STRUCTURE__HEADING_MISSING'], ['BODY_STRUCTURE__HEADING_MISSING']];
      // ACT
      const actual = ['# Journal\n', '# notes\n', '# Notes and more\n'].map((body) =>
        codesOf(check({ headings: [title] }, body)),
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('lets an allowed title repeat inside an enumeration run', () => {
      // ARRANGE
      const entries: HeadingEntry = { purpose: 'enumeration', level: 2, minCount: 2, allowed: [{ value: 'Entry' }] };
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ headings: [entries] }, '## Entry\n\n## Entry\n');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('bodyViolations: section content', () => {
    it('passes a section whose blocks are all of listed kinds, and an empty section', () => {
      // ARRANGE
      const body = '## Context\n\nOne.\n\nTwo.\n\n## Decision\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check(
        { headings: [CONTEXT, { purpose: 'heading', level: 2, pattern: '^Decision$', mayHold: ['prose'] }] },
        body,
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges the section a claimed heading owns up to the next heading of any level', () => {
      // ARRANGE
      const body = '## Context\n\nProse.\n\n### Sub\n\n- a bullet\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ headings: [CONTEXT] }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('governs a subsection by its own entry and never its parent', () => {
      // ARRANGE
      const body = '## Decision\n\nProse.\n\n### 1. First\n\n1. one\n\n### 2. Second\n\n1. one\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check(
        { headings: [{ purpose: 'heading', level: 2, pattern: '^Decision$', mayHold: ['prose'] }, STEP] },
        body,
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges blocks before the first heading never, so a preamble is free', () => {
      // ARRANGE
      const body = '- a preamble bullet\n\n## Context\n\nProse.\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ headings: [CONTEXT] }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('bodyViolations: nested spines and allowed titles', () => {
    it('reports a stray change heading before any release as undefined under a closed spine', () => {
      // ARRANGE
      const body = '# Changelog\n\n### Added\n\n## [1.0.0]\n\n### Added\n';
      const expected = [undefinedHeading(3, 'Added')];
      // ACT
      const actual = check({ unknownHeadings: 'forbidden', headings: CHANGELOG }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a second change heading in one release as repeated, with its entry path and the release it is under', () => {
      // ARRANGE
      const body = '# Changelog\n\n## [1.0.0]\n\n### Added\n\n### Added\n';
      const expected = [
        {
          violation: 'BODY_STRUCTURE__HEADING_REPEATED',
          entry: [1, 0],
          under: '[1.0.0]',
          found: 2,
          requirement: RELEASE_CHANGES[0],
        },
      ];
      // ACT
      const actual = check({ headings: CHANGELOG }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an entry missing under the immediate parent heading, at any depth', () => {
      // ARRANGE
      const details: HeadingEntry = { purpose: 'heading', level: 5, allowed: [{ value: 'Details' }] };
      const summary: HeadingEntry = { purpose: 'heading', level: 3, headings: [details] };
      const parts: HeadingEntry = { purpose: 'enumeration', level: 2, minCount: 1, headings: [summary] };
      const body = '# Guide\n\n## One\n\n### Summary\n\n##### Details\n\n## Two\n\n### Summary\n';
      const expected = [
        { violation: 'BODY_STRUCTURE__HEADING_MISSING', entry: [0, 0, 0, 0], under: 'Summary', requirement: details },
      ];
      // ACT
      const actual = check({ headings: [{ purpose: 'heading', level: 1, headings: [parts] }] }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a nested entry section holding an unlisted kind under its parent', () => {
      // ARRANGE
      const positive: HeadingEntry = { purpose: 'heading', level: 3, mayHold: ['unordered-list'] };
      const consequences: HeadingEntry = { purpose: 'heading', level: 2, headings: [positive] };
      const expected = [
        {
          violation: 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED',
          entry: [0, 0],
          under: 'Consequences',
          content: 'Positive',
          kind: 'prose',
          found: 1,
          requirement: positive,
        },
      ];
      // ACT
      const actual = check({ headings: [consequences] }, '## Consequences\n\n### Positive\n\nProse.\n');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a heading no nested list at its position names as undefined under a closed spine', () => {
      // ARRANGE
      const body = '# Changelog\n\n## [1.0.0]\n\n### Improved\n\n#### Detail\n';
      const expected = [undefinedHeading(3, 'Improved'), undefinedHeading(4, 'Detail')];
      // ACT
      const actual = check({ unknownHeadings: 'forbidden', headings: CHANGELOG }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('bodyViolations: section content', () => {
    it('reports an unlisted kind with the entry index, the heading content, the kind and the count', () => {
      // ARRANGE
      const body = '# T\n\n## Context\n\n- a\n\n1. b\n\n- c\n';
      const expected = [
        [[1], 'Context', 'unordered-list', 2],
        [[1], 'Context', 'ordered-list', 1],
      ];
      // ACT
      const actual = contentOf(check({ headings: [{ purpose: 'heading', level: 1 }, CONTEXT] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('carries the entry verbatim as the requirement, mayHold and intent included', () => {
      // ARRANGE
      const entry: HeadingEntry = { ...CONTEXT, intent: 'Why, in prose.' };
      const expected = [
        {
          violation: 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED',
          entry: [0],
          content: 'Context',
          kind: 'unordered-list',
          found: 1,
          requirement: entry,
        },
      ];
      // ACT
      const actual = check({ headings: [entry] }, '## Context\n\n- a\n');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges each repeat of an enumeration by its own section', () => {
      // ARRANGE
      const body = '### 1. A\n\n1. ok\n\n### 2. B\n\n- bad\n\n### 3. C\n\ntext\n';
      const expected = [
        [[0], '2. B', 'unordered-list', 1],
        [[0], '3. C', 'prose', 1],
      ];
      // ACT
      const actual = contentOf(check({ headings: [STEP] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('orders content findings after every structural finding, by entry then section', () => {
      // ARRANGE
      const body = '## Context\n\n- a\n\n## Extra\n';
      const expected = ['BODY_STRUCTURE__HEADING_MISSING', 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED'];
      // ACT
      const actual = codesOf(
        check({ headings: [CONTEXT, { purpose: 'heading', level: 2, pattern: '^Missing$' }] }, body),
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('bodyViolations: nested spines and allowed titles', () => {
    it('ends a nested list at the next heading of its parent level or shallower, so a later section is never counted', () => {
      // ARRANGE
      const options: HeadingEntry = {
        purpose: 'heading',
        level: 2,
        allowed: [{ value: 'Options' }],
        headings: [{ purpose: 'enumeration', level: 3, minCount: 2 }],
      };
      const body = '## Options\n\n### A\n\n## Decision\n\n### B\n';
      const expected = [[[0, 0], 'Options', 1]];
      // ACT
      const actual = check({ headings: [options] }, body).flatMap((violation) =>
        'found' in violation && 'entry' in violation ? [[violation.entry, violation.under, violation.found]] : [],
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('walks no nested list under a parent entry that claimed nothing, or under its repeat', () => {
      // ARRANGE
      const parent: HeadingEntry = { purpose: 'heading', level: 1, headings: [{ purpose: 'heading', level: 2 }] };
      const expected = [['BODY_STRUCTURE__HEADING_MISSING'], ['BODY_STRUCTURE__HEADING_REPEATED']];
      // ACT
      const actual = ['## Orphan\n', '# One\n\n## Part\n\n# Two\n'].map((body) =>
        codesOf(check({ headings: [parent] }, body)),
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('carries no under on a top-level finding', () => {
      // ARRANGE
      const expected = [{ violation: 'BODY_STRUCTURE__HEADING_MISSING', entry: [0], requirement: CHANGELOG[0] }];
      // ACT
      const actual = check({ headings: [CHANGELOG[0]] }, '# Other\n');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('bodyViolations: section content', () => {
    it('judges nobody for a heading no entry claims, though its parent declares mayHold', () => {
      // ARRANGE
      const body = '## Context\n\nProse.\n\n### Unclaimed\n\n- bullets\n\n## Other\n\n- also unclaimed\n';
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ headings: [CONTEXT] }, body);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges only the claimed one of a repeated heading, the repeat is already a finding of its own', () => {
      // ARRANGE
      const body = '## Context\n\nProse.\n\n## Context\n\n- bullets\n';
      const expected = ['BODY_STRUCTURE__HEADING_REPEATED'];
      // ACT
      const actual = codesOf(check({ headings: [CONTEXT] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges nobody for a misplaced heading: it is moved first and told about its blocks next', () => {
      // ARRANGE
      const body = '## Other\n\n- bullets\n\n## Context\n\nProse.\n';
      const other: HeadingEntry = { purpose: 'heading', level: 2, pattern: '^Other$', mayHold: ['prose'] };
      const expected = ['BODY_STRUCTURE__HEADING_OUT_OF_ORDER'];
      // ACT
      const actual = codesOf(check({ headings: [CONTEXT, other] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges nobody for a repeat outside an enumeration run', () => {
      // ARRANGE
      const body = '### 1. A\n\n1. ok\n\n## Next\n\n### 2. Late\n\n- bullets\n';
      const entries: readonly HeadingEntry[] = [STEP, { purpose: 'heading', level: 2, pattern: '^Next$' }];
      const expected = ['BODY_STRUCTURE__HEADING_OUT_OF_ORDER'];
      // ACT
      const actual = codesOf(check({ headings: entries }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges nobody for an undefined heading under a closed spine', () => {
      // ARRANGE
      const body = '## Context\n\nProse.\n\n## Appendix\n\n- bullets\n';
      const expected = ['BODY_STRUCTURE__HEADING_UNDEFINED'];
      // ACT
      const actual = codesOf(check({ unknownHeadings: 'forbidden', headings: [CONTEXT] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('judges nobody for an optional heading that is absent', () => {
      // ARRANGE
      const entry: HeadingEntry = { ...CONTEXT, presence: 'optional' };
      const expected: readonly unknown[] = [];
      // ACT
      const actual = check({ headings: [entry] }, '## Other\n\n- bullets\n');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('does not end a section at a heading inside a fence, a quote or a list item', () => {
      // ARRANGE
      const body = '## Context\n\n```\n## in fence\n```\n\n> ## in quote\n\n- ## in item\n';
      const expected = [[[0], 'Context', 'unordered-list', 1]];
      // ACT
      const actual = contentOf(check({ headings: [CONTEXT] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('treats a bold label as prose, a nested list as part of its outer list, and a fence as nothing', () => {
      // ARRANGE
      const body = '## Context\n\n**Positive:**\n\n```\ncode\n```\n\n1. a\n   - nested\n';
      const expected = [[[0], 'Context', 'ordered-list', 1]];
      // ACT
      const actual = contentOf(check({ headings: [CONTEXT] }, body));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
