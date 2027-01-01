import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { loadConfig } from '../../foundation/load-config.ts';
import { frontmatterModule } from '../../frontmatter-harness/module.ts';
import { CONFIG_MODULES } from '../module-set.ts';

const README = 'README.md';
const STARTER_CONFIG = 'skills/markdown-harness/assets/starter-config.yaml';

const scratch = mkdtempSync(join(tmpdir(), 'mh-shipped-examples-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function yamlBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  let open: string[] | undefined;
  for (const line of markdown.split('\n')) {
    if (open === undefined && line.trimEnd() === '```yaml') open = [];
    else if (open !== undefined && line.trimEnd() === '```') {
      blocks.push(open.join('\n'));
      open = undefined;
    } else if (open !== undefined) open.push(line);
  }
  return blocks;
}

function configBlocks(markdown: string): string[] {
  return yamlBlocks(markdown).filter((block) => /^(?:frontmatter|indexes):/m.test(block));
}

function loadFromText(yaml: string, name: string) {
  const path = join(scratch, name);
  writeFileSync(path, yaml);
  return loadConfig(path, CONFIG_MODULES);
}

describe('success cases', () => {
  describe('shipped config examples', () => {
    it('loads the starter config the skill points at, with no faults', () => {
      // ARRANGE
      const noFaults = 0;
      const atLeastOneRule = 0;
      // ACT
      const actual = loadConfig(STARTER_CONFIG, CONFIG_MODULES);
      // ASSERT
      expect(actual.faults).toHaveLength(noFaults);
      expect(actual.config?.sectionFor(frontmatterModule)?.rules.length).toBeGreaterThan(atLeastOneRule);
    });

    it('loads every config example in the README, with no faults', () => {
      // ARRANGE
      const noFaults: unknown[] = [];
      const blocks = configBlocks(readFileSync(README, 'utf8'));
      // ACT
      const actual = blocks.map((block, index) => ({
        index,
        faults: loadFromText(block, `readme-${index}.yaml`).faults,
      }));
      // ASSERT
      expect(actual).toEqual(blocks.map((_, index) => ({ index, faults: noFaults })));
    });
  });
});

describe('failure cases', () => {
  describe('shipped config examples', () => {
    it('reports the exact key when a rule in a shipped example loses its ruleId', () => {
      // ARRANGE
      const expected = [{ code: 'CONFIG_INVALID_VALUE', location: 'frontmatter.rules[0].ruleId' }];
      const starter = readFileSync(STARTER_CONFIG, 'utf8');
      const withoutFirstRuleId = starter.replace(/^(\s*)- ruleId: .*$/m, '$1-');
      // ACT
      const actual = loadFromText(withoutFirstRuleId, 'starter-without-ruleid.yaml');
      // ASSERT
      expect(actual.faults).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('shipped config examples', () => {
    it('finds config blocks in the README, so a broken extractor cannot pass over nothing', () => {
      // ARRANGE
      const atLeastOne = 0;
      // ACT
      const actual = configBlocks(readFileSync(README, 'utf8'));
      // ASSERT
      expect(actual.length).toBeGreaterThan(atLeastOne);
    });
  });
});
