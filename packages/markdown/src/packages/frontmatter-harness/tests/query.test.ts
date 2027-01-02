import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { checkModules } from '../../foundation/lib/config/module-sections.pure.ts';
import { fileNameOf, folderOf } from '../../foundation/lib/tree/selector-grammar.pure.ts';
import { frontmatterModule } from '../module.ts';
import { queryPath } from '../query.ts';
import { validateFrontmatterSection } from '../validate-config.ts';

const { markdown } = parse(readFileSync('fixtures/conformance/frontmatter/hancrafted.config.yaml', 'utf8'));
const { value: settings } = checkModules(markdown, [frontmatterModule]);
if (settings === undefined) throw new Error('the conformance config must load for this suite to mean anything');
const section = settings.sectionFor(frontmatterModule);
if (section === undefined)
  throw new Error('the conformance config must name this Module for this suite to mean anything');

const UNCLAIMED = undefined;

describe('success cases', () => {
  describe('queryPath', () => {
    it('resolves a reference page to the reference rule, intent verbatim', () => {
      // ARRANGE
      const verbatim = 'Reference pages are looked up by slug and say how far they can be trusted';
      const expected = { ruleId: 'reference', intent: verbatim };
      // ACT
      const actual = queryPath('docs/reference/api-limits.md', section);
      // ASSERT
      expect(actual?.rule).toEqual(expected);
    });

    it('answers a frontmatter-forbidden rule with nothing else to ask', () => {
      // ARRANGE
      const expected = { frontmatter: 'forbidden' };
      // ACT
      const actual = queryPath('index.md', section);
      // ASSERT
      expect(actual?.requirements).toEqual(expected);
    });

    it('matches a name-only selector against a deeply nested file', () => {
      // ARRANGE
      const expected = 'log-files';
      // ACT
      const actual = queryPath('docs/datasets/log.md', section);
      // ASSERT
      expect(actual?.rule.ruleId).toBe(expected);
    });

    it('claims nothing about which Module made the claim', () => {
      // ARRANGE
      const expected = ['rule', 'requirements'];
      // ACT
      const actual = queryPath('docs/reference/api-limits.md', section);
      // ASSERT
      expect(Object.keys(actual ?? {})).toEqual(expected);
    });

    it('matches every folder and file-name token the validator admits from a normalised path', () => {
      // ARRANGE
      const paths = [
        { path: 'README.md', ruleId: 'root-file' },
        { path: 'docs/vision/product.md', ruleId: 'nested-file' },
      ];
      const expected = paths.map(({ ruleId }) => ({ faults: [], ruleId }));
      // ACT
      const actual = paths.map(({ path, ruleId }) => {
        const validation = validateFrontmatterSection({
          rules: [
            {
              ruleId,
              intent: 'A round-trip token reaches the path that emitted it',
              folders: [folderOf(path)],
              fileNames: [fileNameOf(path)],
              frontmatter: 'forbidden',
            },
          ],
        });

        return {
          faults: validation.faults,
          ruleId: queryPath(path, validation.section)?.rule.ruleId,
        };
      });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('queryPath', () => {
    it('passes by a path no rule selects', () => {
      // ARRANGE
      const unnamed = 'README.md';
      // ACT
      const actual = queryPath(unnamed, section);
      // ASSERT
      expect(actual).toBe(UNCLAIMED);
    });

    it('passes by a path excluded with no later rule to catch it', () => {
      // ARRANGE
      const excluded = 'docs/research/vendor/imported.md';
      // ACT
      const actual = queryPath(excluded, section);
      // ASSERT
      expect(actual).toBe(UNCLAIMED);
    });

    it('passes by a path this Module was never given a section for', () => {
      // ARRANGE
      const noSection = undefined;
      // ACT
      const actual = queryPath('docs/reference/api-limits.md', noSection);
      // ASSERT
      expect(actual).toBe(UNCLAIMED);
    });
  });
});

describe('edge cases', () => {
  describe('queryPath', () => {
    it('lets the narrower rule written first beat the broad one below it', () => {
      // ARRANGE
      const expected = 'provenance-exemplar';
      // ACT
      const actual = queryPath('docs/research/provenance.md', section);
      // ASSERT
      expect(actual?.rule.ruleId).toBe(expected);
    });

    it('strips leading decoration and still selects the same rule', () => {
      // ARRANGE
      const decorated = './docs/reference/api-limits.md';
      const expected = 'reference';
      // ACT
      const actual = queryPath(decorated, section);
      // ASSERT
      expect(actual?.rule.ruleId).toBe(expected);
    });

    it('answers about a path that does not exist', () => {
      // ARRANGE
      const expected = 'reference';
      // ACT
      const actual = queryPath('docs/reference/never-written.md', section);
      // ASSERT
      expect(actual?.rule.ruleId).toBe(expected);
    });

    it('passes by a path the corpus walk would never have collected', () => {
      // ARRANGE
      const notMarkdown = 'docs/reference/never-written.txt';
      // ACT
      const actual = queryPath(notMarkdown, section);
      // ASSERT
      expect(actual).toBe(UNCLAIMED);
    });
  });
});
