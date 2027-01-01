import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { linesAt, messagesAt, projectLinter } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const RULES = ['no-comments'];
const ADR_FILE = '.archgate/adrs/HCODE-003-comments.md';
const ADR = readFileSync(new URL('../../packs/adrs/HCODE-003-comments.md', import.meta.url), 'utf8');
const DIRECTIVE = `// ${'eslint'}-disable-next-line`;

const ALLOWED = {
  'bare-markers.ts': "it('x', () => {\n  // ARRANGE\n  // ACT\n  // ASSERT\n});\n",
  'expected-error.ts': '// @ts-expect-error\nconst a: number = "x";\n',
  'expected-error-slot.tsx': 'export const A = () => <b>{/* @ts-expect-error */}</b>;\n',
  'reference.ts': '/// <reference types="node" />\nexport const a = 1;\n',
  'pointer.ts': '// decision: HCODE-003 §1\nexport const a = 1;\n',
  'directive.ts': `${DIRECTIVE}\nexport const a = 1;\n`,
  'text-with-slashes.ts': "export const url = 'http://example.test/*not*/';\n",
  'jsx-url.tsx': 'export const A = () => <a href="x">http://example.com/p</a>;\n',
  'jsx-text.tsx': 'export const A = () => (\n  <p>\n    text // no\n    <b>x</b> /* no */\n  </p>\n);\n',
  'jsx-attribute.tsx': 'export const A = () => <div a="//x">{1}</div>;\n',
  'generic-arrow.tsx': 'export const id = <T,>(x: T) => x;\n',
  'template.ts': 'export const t = `a // b /* c`;\n',
  'nested-template.ts': 'export const t = `a ${b ? `// in` : 1} // text`;\n',
  'escaped-slash.ts': "export const s = (h: string) => h.replace(/^https?:\\/\\//, '');\n",
  'regex-class.ts': 'export const r = /[///]x/;\n',
  'division.ts': 'export const d = (a / b / c) + x++ / 2 + (a) / 2 + y[0] / 2;\n',
  'shebang.mjs': '#!/usr/bin/env node\nexport const a = 1;\n',
  'shebang-with-slashes.mjs': '#!/usr/bin/env -S node --import=file:///x.mjs\nexport const a = 1;\n',
  'jsx-text.jsx': 'export const A = () => <p>http://example.com/p // no</p>;\n',
  'table.generated.ts': '// Written by a script.\nexport const a = 1;\n',
};

const REFUSED: Readonly<Record<string, readonly [string, number]>> = {
  'behind-code.ts': ['const a = 1; // explain\n', 1],
  'docs.ts': ['/** Adds. */\nexport const add = 1;\n', 1],
  'header.ts': ['// This module does things.\nexport const a = 1;\n', 1],
  'text-after-marker.ts': ["it('x', () => {\n  // ARRANGE the inputs\n});\n", 2],
  'text-after-marker-behind-code.ts': ['const a = 1; // ACT now\n', 1],
  'text-after-expected-error.ts': ['// @ts-expect-error wrong type\nconst a: number = "x";\n', 1],
  'after-children.tsx': ['export const A = () => <b>x</b>; // c\n', 1],
  'jsx-slot.tsx': ['export const A = () => <b>{/* c */}</b>;\n', 1],
  'after-generic-arrow.tsx': ['export const id = <T,>(x: T) => x; // c\n', 1],
  'after-regex.ts': ['export const r = /ab+c/g; // c\n', 1],
  'after-nested-template.ts': ['export const t = `a ${`b`}`; // c\n', 1],
  'after-division.ts': ['export const d = a / b; // c\n', 1],
  'after-division-of-a-group.ts': ['export const d = (a) / 2; // c\n', 1],
  'after-division-of-an-increment.ts': ['let x = 1;\nexport const d = x++ / 2; // c\n', 2],
  'after-regex-behind-in.ts': ["export const d = 'a' in /'/; // c\n", 1],
  'after-default-generic-arrow.tsx': ['export const id = <T = unknown,>(x: T) => x; // c\n', 1],
  'after-const-generic-arrow.tsx': ['export const id = <const T,>(x: T) => x; // c\n', 1],
  'after-crlf.ts': ['export const a = 1;\r\n// c\r\n', 2],
  'prose-like-a-directive.ts': [`// ${'fallow'}-ignore this, it explains\nexport const a = 1;\n`, 1],
  'after-long-template.ts': ['export const t = `a\nb`;\n// c\n', 3],
  'fixtures/helper.ts': ['// prose\nexport const a = 1;\n', 1],
};

const answer = lintProject({
  rules: RULES,
  files: { ...ALLOWED, ...Object.fromEntries(Object.entries(REFUSED).map(([path, [text]]) => [path, text])) },
});

const withAdr = (adr: string) =>
  lintProject({ rules: RULES, files: { [ADR_FILE]: adr, 'a.ts': 'export {};\n', 'b.ts': 'export {};\n' } });

describe('success cases', () => {
  it.each(Object.keys(ALLOWED))('passes %s', (path) => {
    // ARRANGE
    const expected = '';
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe(expected);
  });

  it('agrees with the registry table of the shipped ADR', () => {
    // ARRANGE
    const adr = ADR;
    // ACT
    const { exit } = withAdr(adr);
    // ASSERT
    expect(exit).toBe(0);
  });
});

describe('failure cases', () => {
  it.each(Object.entries(REFUSED))('refuses %s on the right line', (path, [, line]) => {
    // ARRANGE
    const expected = [line];
    // ACT
    const lines = linesAt(answer, path);
    // ASSERT
    expect(lines).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reports that the ADR with the registry table is gone', () => {
    // ARRANGE
    const files = { '.archgate/adrs/HADR-001-adr-content.md': '# Any\n', 'a.ts': 'export {};\n' };
    // ACT
    const { findings } = lintProject({ rules: RULES, files });
    // ASSERT
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain(`${ADR_FILE} does not exist`);
  });

  it('reports once that the registry table of the ADR and the rule differ', () => {
    // ARRANGE
    const adr = ADR.replace('`/// <reference … />`', '`// @vitest-environment`');
    // ACT
    const { findings } = withAdr(adr);
    // ASSERT
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain('missing from the rule: `// @vitest-environment`');
  });
});
