/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-004-pure-classifier.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['pure-no-ambient-reads'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string, path = 'src/packages/billing/lib/total.pure.ts', config = CONFIG) => {
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': config, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes a function of its arguments that reads a supplied Date in UTC', async () => {
    // ARRANGE
    const source = 'export const year = (at: Date): number => at.getUTCFullYear() + Math.max(0, 1);\n';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes the pure functions of node:path and every Math member but random', async () => {
    // ARRANGE
    const source = [
      "import { join, relative, dirname } from 'node:path';",
      "import path from 'node:path';",
      "export const here = (root: string): string => join(dirname(relative(root, 'a/b')), path.basename('c'));",
      'export const twice = (n: number): number => Math.floor(Math.sqrt(n));',
    ].join('\n');
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('judges a pure file of a workspace layout and ignores the impure one', async () => {
    // ARRANGE
    const source = `export const now = () => Date.${'now'}();\n`;
    const config = JSON.stringify({ sourceGlobs: ['packages/*/src/**/*.ts'] });
    // ACT
    const pure = await run(source, 'packages/verify/src/plan/clock.pure.ts', config);
    const impure = await run(source, 'packages/verify/src/plan/clock.impure.ts', config);
    // ASSERT
    expect([pure.length, impure.length]).toEqual([1, 0]);
  });

  it('reports the line of a multi-line resolve import', async () => {
    // ARRANGE
    const source = "export const a = 1;\nimport {\n  resolve,\n} from 'node:path';\n";
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations.map((violation) => violation.line)).toEqual([2]);
  });
});

describe('failure cases', () => {
  it.each([
    `const r = Math.${'random'}();`,
    `const t = Date.${'now'}();`,
    `const t = new ${'Date'}();`,
    'const t = new Date(...parts);',
    'const h = at.getHours();',
    'const s = n.toLocaleString();',
    'const e = process.env.X;',
    'const m = Math["random"];',
    'const M = Math;',
    "import { resolve } from 'node:path';",
    "import { join, resolve as toAbsolute } from 'path';",
    "import {\n  join,\n  resolve,\n} from 'node:path';",
    "const a = path.resolve('x');",
    "const a = posix.resolve('x');",
  ])('fails %s', async (source) => {
    // ARRANGE
    const tag = '(HMOD-004 [pure-no-ambient-reads])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores files without the pure classifier', async () => {
    // ARRANGE
    const source = `export const now = () => Date.${'now'}();\n`;
    // ACT
    const violations = await run(source, 'src/packages/billing/lib/clock.impure.ts');
    // ASSERT
    expect(violations).toEqual([]);
  });
});
