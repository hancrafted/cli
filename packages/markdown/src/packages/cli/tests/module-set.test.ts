import { describe, expect, it } from 'vitest';

import { bodyStructureModule } from '../../body-structure-harness/module.ts';
import { loadConfig } from '../../foundation/load-config.ts';
import type { LoadedConfig, ModuleDescriptor } from '../../response-contract/lib/config-module.types.ts';
import { MODULE_SET } from '../module-set.ts';

function duplicateKeys(modules: readonly ModuleDescriptor<unknown>[]): readonly string[] {
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const module of modules) {
    if (seen.has(module.key)) repeated.push(module.key);
    seen.add(module.key);
  }
  return repeated;
}

function descriptorFor(key: string): ModuleDescriptor<unknown> {
  return {
    key,
    validateSection: () => ({ faults: [] }),
    query: () => undefined,
    audit: () => undefined,
    assess: () => undefined,
    check: () => undefined,
  };
}

type AuditAnswer = ReturnType<NonNullable<(typeof MODULE_SET)[number]['audit']>>;

function auditAnswerOf(audit: AuditAnswer): { rows: number; wins: number | undefined } | { refused: string } {
  if (!('rules' in audit)) return { refused: audit.path };
  return { rows: audit.rules.length, wins: audit.rules.find((row) => row.rule.ruleId === 'log-files')?.won };
}

const NOT_IMPLEMENTED = 'not implemented';

function assessedState(
  module: (typeof MODULE_SET)[number],
  asked: { file: { root: string; path: string }; now: string; config: LoadedConfig },
): string | undefined {
  if (!('assess' in module) || module.assess === undefined) return NOT_IMPLEMENTED;
  return module.assess(asked.file, asked.now, asked.config)?.state;
}

describe('success cases', () => {
  describe('the declared Module set', () => {
    // spec: packages/markdown/docs/decision-records/0010-module-dimension-in-audit-and-assess.md#audit-and-assessment-preserve-module-local-meaning-before-core-composes-them
    it('reaches every read verb through each declared descriptor', () => {
      // ARRANGE
      const configPath = 'fixtures/conformance/frontmatter/markdown-harness.config.yaml';
      const root = 'fixtures/conformance/frontmatter';
      const stalePath = 'docs/freshness/stale.md';
      const logPath = 'docs/log.md';
      const instant = '2026-12-01T00:00:00Z';
      const frontmatterRules = 10;
      const expected = [
        {
          key: 'frontmatter',
          queryRule: 'log-files',
          audit: { rows: frontmatterRules, wins: 1 },
          assessment: 'stale',
          check: 'checked',
        },
        {
          key: 'body-structure',
          queryRule: undefined,
          audit: { rows: 0, wins: undefined },
          assessment: NOT_IMPLEMENTED,
          check: 'checked',
        },
      ];
      const loaded = loadConfig(configPath, MODULE_SET);
      if (loaded.config === undefined)
        throw new Error('the conformance config must load for this suite to mean anything');
      const config = loaded.config;
      // ACT
      const actual = MODULE_SET.map((module) => {
        const audit = module.audit?.(root, [logPath], config);
        return {
          key: module.key,
          queryRule: module.query?.(logPath, config)[0]?.rule.ruleId,
          audit: audit === undefined ? NOT_IMPLEMENTED : auditAnswerOf(audit),
          assessment: assessedState(module, { file: { root, path: stalePath }, now: instant, config }),
          check: module.check?.(root, [logPath], config).kind,
        };
      });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('implements only the command verbs each Module has something to say about', () => {
      // ARRANGE
      const verbs = ['query', 'audit', 'assess', 'check'] as const;
      const expected = [
        { key: 'frontmatter', verbs: ['query', 'audit', 'assess', 'check'] },
        { key: 'body-structure', verbs: ['query', 'audit', 'check'] },
      ];
      // ACT
      const actual = MODULE_SET.map((module) => ({ key: module.key, verbs: verbs.filter((verb) => verb in module) }));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('claims each top-level key once', () => {
      // ARRANGE
      const none: readonly string[] = [];
      // ACT
      const actual = duplicateKeys(MODULE_SET);
      // ASSERT
      expect(actual).toEqual(none);
    });

    it('declares at least one Module, so the key set it derives is not empty', () => {
      // ARRANGE
      const atLeastOne = 0;
      // ACT
      const actual = MODULE_SET.map((module) => module.key);
      // ASSERT
      expect(actual.length).toBeGreaterThan(atLeastOne);
    });
  });
});

describe('failure cases', () => {
  describe('the declared Module set', () => {
    it('keeps an audit that refused apart from one that tallied nothing', () => {
      // ARRANGE
      const root = 'fixtures/conformance/body-structure/docs/folders__research-folder-reach';
      const absent = 'docs/research/absent.md';
      const expected = { refused: `${root}/${absent}` };
      const loaded = loadConfig(`${root}/markdown-harness.config.yaml`, MODULE_SET);
      if (loaded.config === undefined)
        throw new Error('the body-structure spec folder config must load for this case to mean anything');
      const config = loaded.config;
      // ACT
      const audit = bodyStructureModule.audit?.(root, [absent], config);
      if (audit === undefined)
        throw new Error('the body-structure Module must implement audit for this case to mean anything');
      const actual = auditAnswerOf(audit);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names the key two descriptors both claim', () => {
      // ARRANGE
      const contested = 'frontmatter';
      const expected = [contested];
      const collided = [descriptorFor(contested), descriptorFor('indexes'), descriptorFor(contested)];
      // ACT
      const actual = duplicateKeys(collided);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('the declared Module set', () => {
    it('finds nothing to report in a set of distinct keys', () => {
      // ARRANGE
      const none: readonly string[] = [];
      const distinct = [descriptorFor('frontmatter'), descriptorFor('indexes'), descriptorFor('drift')];
      // ACT
      const actual = duplicateKeys(distinct);
      // ASSERT
      expect(actual).toEqual(none);
    });
  });
});
