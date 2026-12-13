/// <reference path="../rules.d.ts" />

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-003-comments.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['no-comments'];
const ADR_MD = readFileSync(new URL('./HCODE-003-comments.md', import.meta.url), 'utf8');
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], jsdocGlobs: ['src/index.ts'] });

const filesWith = (source: string, path = 'src/a.ts') => ({
  'harness.config.json': CONFIG,
  '.archgate/adrs/HCODE-003-comments.md': ADR_MD,
  [path]: source,
});

describe('success cases', () => {
  it.each([
    ['code with no comment', 'export const a = 1;\n'],
    ['bare test markers', "it('x', () => {\n  // ARRANGE\n  // ACT\n  // ASSERT\n});\n"],
    ['a bare ts-expect-error', '// @ts-expect-error\nconst a: number = "x";\n'],
    ['a pointer marker', '// decision: HCODE-003 §1\nexport const a = 1;\n'],
    ['a debt marker', '// debt: .audit/debts.tsv\nexport const a = 1;\n'],
    ['a comment-like string', "export const url = 'http://example.test/*not*/';\n"],
  ])('passes %s', async (_label, source) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(filesWith(source));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('allows JSDoc on an export in a jsdocGlobs file', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(filesWith('/** Adds. */\nexport const add = 1;\n', 'src/index.ts'));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a line comment', 'const a = 1; // explain\n'],
    ['JSDoc on an export outside jsdocGlobs', '/** Adds. */\nexport const add = 1;\n'],
    ['a marker with trailing text', "it('x', () => {\n  // ARRANGE the inputs\n});\n"],
    ['a file header', '// This module does things.\nexport const a = 1;\n'],
  ])('fails %s', async (_label, source) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(filesWith(source));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-003 [no-comments])');
  });

  it('fails when the ADR registry table and the rule differ', async () => {
    // ARRANGE
    const files = filesWith('export const a = 1;\n');
    files['.archgate/adrs/HCODE-003-comments.md'] = ADR_MD.replace(
      '`/// <reference … />`',
      '`/// <reference … />`, `// @vitest-environment`',
    );
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/registry table and the rule's registry differ/);
  });
});

describe('edge cases', () => {
  it('leaves suppression directives to HCODE-002 and skips fixtures', async () => {
    // ARRANGE
    const files = {
      ...filesWith(`// ${'eslint'}-disable-next-line\nexport const a = 1;\n`),
      'src/fixtures/x.ts': '// prose\n',
    };
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
