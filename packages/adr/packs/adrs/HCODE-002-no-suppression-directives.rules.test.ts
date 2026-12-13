/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-002-no-suppression-directives.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['no-suppression-directives'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], adrExemptions: { 'HCODE-002': ['src/legacy/**'] } });

describe('success cases', () => {
  it('passes code with no directive', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'harness.config.json': CONFIG, 'src/a.ts': 'export const a = 1;\n' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('governs a file that sourceGlobs lists with a leading ./, and names it without the ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['./src/**/*.ts'] });
    const files = { 'harness.config.json': config, 'src/a.ts': `// ${'eslint'}-disable-next-line\nexport const a = 1;\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((violation) => violation.file)).toEqual(['src/a.ts']);
  });

  it.each([
    `// ${'eslint'}-disable-next-line no-console`,
    `/* ${'oxlint'}-disable */`,
    `// ${'oxlint'}-disable-line`,
    `// ${'fallow'}-ignore-next-line unused-export`,
    `// ${'fallow'}-ignore-file`,
    `// ${'fallow'}-override-threshold-next-line maxCyclomatic=30`,
  ])('fails on %s', async (directive) => {
    // ARRANGE
    const files = { 'harness.config.json': CONFIG, 'src/a.ts': `${directive}\nexport const a = 1;\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-002 [no-suppression-directives])');
  });
});

describe('edge cases', () => {
  it('exempts a file that sourceGlobs lists with a leading ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['./src/**/*.ts'], adrExemptions: { 'HCODE-002': ['src/legacy/**'] } });
    const files = { 'harness.config.json': config, 'src/legacy/a.ts': `// ${'eslint'}-disable-next-line\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips files the config exempts and files outside sourceGlobs', async () => {
    // ARRANGE
    const files = {
      'harness.config.json': CONFIG,
      'src/legacy/old.ts': `// ${'eslint'}-disable\n`,
      'scripts/tool.ts': `// ${'eslint'}-disable\n`,
    };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('defaults to src/**/*.ts when the project has no harness.config.json', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'src/a.ts': `// ${'eslint'}-disable-next-line\n` });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });
});
