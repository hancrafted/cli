/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-002-no-suppression-directives.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['no-suppression-directives'];

describe('success cases', () => {
  it('passes code with no directive', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'src/a.ts': 'export const a = 1;\n' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    `// ${'eslint'}-disable-next-line no-console`,
    `/* ${'oxlint'}-disable */`,
    `// ${'oxlint'}-disable-line`,
    `// ${'fallow'}-ignore-next-line unused-export`,
    `// ${'fallow'}-ignore-file`,
    `// ${'fallow'}-override-threshold-next-line maxCyclomatic=30`,
  ])('fails on %s', async (directive) => {
    // ARRANGE
    const files = { 'src/a.ts': `${directive}\nexport const a = 1;\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-002 [no-suppression-directives])');
  });
});

describe('edge cases', () => {
  it.each([
    ['a line of its own', '/*\n  ', 2],
    ['a line of its own behind a star', '/*\n * ', 2],
    ['a line far below', '/*\n\n\n', 4],
    ['a line of its own after CRLF', '/*\r\n', 2],
    ['a no-break space', '/*\u00a0', 1],
    ['a no-break space in a line comment', '//\u00a0', 1],
    ['a next-line character', '/*\u0085', 1],
    ['a line separator', '/*\u2028', 1],
    ['a vertical tab', '/*\u000b', 1],
  ])('finds a directive after %s', async (_label, opening, line) => {
    // ARRANGE
    const files = { 'src/a.ts': `${opening}${'oxlint'}-disable\n*/\nexport const a = 1;\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((violation) => violation.line)).toEqual([line]);
  });

  it('takes an empty line comment and the code below it for no directive', async () => {
    // ARRANGE
    const files = { 'src/a.ts': `//\n${'eslint'}-disable;\n` };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads every code file wherever it is, whatever harness.config.json says, and no generated one', async () => {
    // ARRANGE
    const directive = `// ${'eslint'}-disable\n`;
    const config = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], adrExemptions: { 'HCODE-002': ['scripts/**'] } });
    const governed = ['.archgate/adrs/a.rules.ts', 'root.cjs', 'scripts/tool.mjs', 'src/view.tsx'];
    const files = {
      'harness.config.json': config,
      'src/table.generated.ts': directive,
      'docs/guide.md': directive,
      ...Object.fromEntries(governed.map((path) => [path, directive])),
    };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((violation) => violation.file)).toEqual(governed);
  });
});
