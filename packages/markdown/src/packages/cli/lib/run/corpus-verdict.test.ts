import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { loadConfig } from '../../../foundation/load-config.ts';
import type { ModuleCheck } from '../../../response-contract/index.ts';
import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import { checkVerdict, corpusVerdict } from './corpus-verdict.pure';

const MISSING_TYPE = {
  field: 'type',
  violation: 'FRONTMATTER__MISSING_REQUIRED_FIELD',
  requirement: { presence: 'required' },
} as const;

const scratch = mkdtempSync(join(tmpdir(), 'mh-corpus-verdict-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

interface StandInSection {
  intent: string;
}

function moduleNamed(key: string): ModuleDescriptor<StandInSection> {
  return {
    key,
    validateSection(raw: unknown) {
      const intent = (raw as { intent?: unknown } | null)?.intent;
      if (typeof intent !== 'string') return { faults: [{ code: 'CONFIG_INVALID_VALUE', location: `${key}.intent` }] };
      return { section: { intent }, faults: [] };
    },
    query: () => undefined,
    audit: () => undefined,
    assess: () => undefined,
    check: () => undefined,
  };
}

function checkOf(corpus: readonly string[], section: StandInSection | undefined): ModuleCheck {
  if (section === undefined) return { governed: [], files: [] };
  return {
    governed: corpus,
    files: corpus.map((path) => ({
      path,
      ruleId: 'the-rule',
      ruleIntent: section.intent,
      violations: [MISSING_TYPE],
    })),
  };
}

describe('success cases', () => {
  describe('corpusVerdict', () => {
    it("nests a file's findings under the Module that made them, in declared order", () => {
      // ARRANGE
      const corpus = ['docs/a.md'];
      const zulu = {
        module: 'zulu',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'z-rule', ruleIntent: 'Zulu asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const alpha = {
        module: 'alpha',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'a-rule', ruleIntent: 'Alpha asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const expected = [
        {
          path: 'docs/a.md',
          modules: [
            { module: 'zulu', ruleId: 'z-rule', ruleIntent: 'Zulu asks for a type', violations: [MISSING_TYPE] },
            { module: 'alpha', ruleId: 'a-rule', ruleIntent: 'Alpha asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      ];
      // ACT
      const actual = corpusVerdict(corpus, [zulu, alpha]);
      // ASSERT
      expect(actual.files).toEqual(expected);
    });

    it('reports the blocks in declared Module order, whatever order the config wrote the keys in', () => {
      // ARRANGE
      const config = join(scratch, 'reversed-keys.yaml');
      writeFileSync(config, 'alpha:\n  intent: Alpha asks for a type\nzulu:\n  intent: Zulu asks for a type\n');
      const declared = [moduleNamed('zulu'), moduleNamed('alpha')];
      const corpus = ['docs/a.md'];
      const expected = [
        { module: 'zulu', ruleIntent: 'Zulu asks for a type' },
        { module: 'alpha', ruleIntent: 'Alpha asks for a type' },
      ];
      // ACT
      const loaded = loadConfig(config, declared);
      const answers = declared.map((descriptor) => ({
        module: descriptor.key,
        answer: checkOf(corpus, loaded.config?.sectionFor(descriptor)),
      }));
      const actual = corpusVerdict(corpus, answers).files.flatMap((file) =>
        file.modules.map((block) => ({ module: block.module, ruleIntent: block.ruleIntent })),
      );
      // ASSERT
      expect(loaded.faults).toEqual([]);
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('corpusVerdict', () => {
    it('refuses the corpus when any Module could not read a governed file', () => {
      // ARRANGE
      const corpus = ['docs/a.md'];
      const unreadable = { kind: 'unreadable' as const, path: '/fixture/docs/a.md' };
      const answers = [
        { module: 'zulu', answer: { kind: 'checked' as const, result: { governed: [], files: [] } } },
        { module: 'alpha', answer: unreadable },
      ];
      // ACT
      const actual = checkVerdict(corpus, answers);
      // ASSERT
      expect(actual).toEqual(unreadable);
    });

    it('lists only the Modules with a finding, not every Module that governed the file', () => {
      // ARRANGE
      const corpus = ['docs/a.md'];
      const zulu = {
        module: 'zulu',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'z-rule', ruleIntent: 'Zulu asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const quiet = { module: 'alpha', answer: { governed: ['docs/a.md'], files: [] } };
      const expected = ['zulu'];
      // ACT
      const actual = corpusVerdict(corpus, [zulu, quiet]).files.flatMap((file) =>
        file.modules.map((block) => block.module),
      );
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps walker order across Modules governing different halves of the corpus', () => {
      // ARRANGE
      const corpus = ['docs/a.md', 'docs/b.md'];
      const zulu = {
        module: 'zulu',
        answer: {
          governed: ['docs/b.md'],
          files: [
            { path: 'docs/b.md', ruleId: 'z-rule', ruleIntent: 'Zulu asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const alpha = {
        module: 'alpha',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'a-rule', ruleIntent: 'Alpha asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const expected = ['docs/a.md', 'docs/b.md'];
      // ACT
      const actual = corpusVerdict(corpus, [zulu, alpha]).files.map((file) => file.path);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('corpusVerdict', () => {
    it('counts a file two Modules govern once, and both its findings', () => {
      // ARRANGE
      const corpus = ['docs/a.md'];
      const zulu = {
        module: 'zulu',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'z-rule', ruleIntent: 'Zulu asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const alpha = {
        module: 'alpha',
        answer: {
          governed: ['docs/a.md'],
          files: [
            { path: 'docs/a.md', ruleId: 'a-rule', ruleIntent: 'Alpha asks for a type', violations: [MISSING_TYPE] },
          ],
        },
      };
      const expected = { governedFiles: 1, invalidFiles: 1, totalViolations: 2 };
      // ACT
      const actual = corpusVerdict(corpus, [zulu, alpha]).summary;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers a corpus no Module governs as nothing governed and nothing wrong', () => {
      // ARRANGE
      const corpus = ['docs/a.md'];
      const silent = { module: 'zulu', answer: { governed: [], files: [] } };
      const expected = { summary: { governedFiles: 0, invalidFiles: 0, totalViolations: 0 }, files: [] };
      // ACT
      const actual = corpusVerdict(corpus, [silent]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
