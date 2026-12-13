/// <reference path="../rules.d.ts" />

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-003-comments.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['no-comments'];
const ADR_MD = readFileSync(new URL('./HCODE-003-comments.md', import.meta.url), 'utf8');
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], jsdocGlobs: ['src/index.ts'] });

const LEXER_CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.{ts,tsx,css}'] });

const lexerFiles = (source: string, path: string) => ({
  'harness.config.json': LEXER_CONFIG,
  '.archgate/adrs/HCODE-003-comments.md': ADR_MD,
  [path]: source,
});

const linesFlagged = async (source: string, path: string): Promise<(number | undefined)[]> => {
  const { ctx, violations } = fakeRuleContext(lexerFiles(source, path));
  await rule.check(ctx);
  return violations.map((violation) => violation.line);
};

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

  describe('the lexer', () => {
    it.each([
      ['JSX text holding a URL', 'src/a.tsx', 'export const A = () => <a href="x">http://example.com/p</a>;\n'],
      [
        'JSX text holding // and /*',
        'src/a.tsx',
        'export const A = () => (\n  <p>\n    text // no\n    <b>x</b> /* no */\n  </p>\n);\n',
      ],
      ['a JSX attribute holding //', 'src/a.tsx', 'export const A = () => <div a="//x">{1}</div>;\n'],
      ['a generic arrow in a tsx file', 'src/a.tsx', 'export const id = <T,>(x: T) => x;\n'],
      ['a template literal holding // and /*', 'src/a.ts', 'export const t = `a // b /* c`;\n'],
      ['a template nested in a substitution', 'src/a.ts', 'export const t = `a ${b ? `// in` : 1} // text`;\n'],
      [
        'a regex literal ending in an escaped slash',
        'src/a.ts',
        "export const s = (h: string) => h.replace(/^https?:\\/\\//, '');\n",
      ],
      ['a regex class holding slashes', 'src/a.ts', 'export const r = /[///]x/;\n'],
      ['division and increment', 'src/a.ts', 'export const d = (a / b / c) + x++ / 2 + (a) / 2 + y[0] / 2;\n'],
      ['a shebang line', 'src/a.ts', '#!/usr/bin/env node\nexport const a = 1;\n'],
      ['a CSS string holding a comment opener', 'src/a.css', 'a { content: "/* x */"; }\n'],
    ])('passes %s', async (_label, path, source) => {
      // ARRANGE
      const expected: unknown[] = [];
      // ACT
      const actual = await linesFlagged(source, path);
      // ASSERT
      expect(actual).toEqual(expected);
    });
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

  describe('the lexer', () => {
    it.each([
      { label: 'after JSX children', path: 'src/a.tsx', source: 'export const A = () => <b>x</b>; // c\n', lines: [1] },
      {
        label: 'in a JSX expression slot',
        path: 'src/a.tsx',
        source: 'export const A = () => <b>{/* c */}</b>;\n',
        lines: [1],
      },
      {
        label: 'after a generic arrow in a tsx file',
        path: 'src/a.tsx',
        source: 'export const id = <T,>(x: T) => x; // c\n',
        lines: [1],
      },
      { label: 'after a regex literal', path: 'src/a.ts', source: 'export const r = /ab+c/g; // c\n', lines: [1] },
      {
        label: 'after a template literal with a nested template',
        path: 'src/a.ts',
        source: 'export const t = `a ${`b`}`; // c\n',
        lines: [1],
      },
      { label: 'after a division', path: 'src/a.ts', source: 'export const d = a / b; // c\n', lines: [1] },
      {
        label: 'on the line after a multi-line template',
        path: 'src/a.ts',
        source: 'export const t = `a\nb`;\n// c\n',
        lines: [3],
      },
      { label: 'in CSS', path: 'src/a.css', source: 'a {\n  color: red; /* c */\n}\n', lines: [2] },
    ])('fails a comment $label, on the right line', async ({ path, source, lines }) => {
      // ARRANGE
      const expected = lines;
      // ACT
      const actual = await linesFlagged(source, path);
      // ASSERT
      expect(actual).toEqual(expected);
    });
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
