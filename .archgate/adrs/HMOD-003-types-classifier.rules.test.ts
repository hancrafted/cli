/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-003-types-classifier.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['hmod-types-placement'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const WORKSPACE_CONFIG = JSON.stringify({
  sourceGlobs: ['packages/*/src/**/*.ts'],
  packageGlob: ['packages/kernel/src', 'packages/verify/src'],
});

const run = async (path: string, source: string, config = CONFIG) => {
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': config, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes declarations in a types file and a re-export from an entry point', async () => {
    // ARRANGE
    const types =
      "import type { Money } from './money.types';\nexport interface Invoice { total: Money }\nexport type Id = string;\n";
    const entry = "export type { Invoice } from './lib/invoice.types';\ninterface Local { a: 1 }\n";
    // ACT
    const fromTypes = await run('src/packages/billing/lib/invoice.types.ts', types);
    const fromEntry = await run('src/packages/billing/index.ts', entry);
    // ASSERT
    expect([...fromTypes, ...fromEntry]).toEqual([]);
  });

  it('passes declarations in a types file and a type re-export from an entry point in a workspace layout', async () => {
    // ARRANGE
    const types = 'export interface Ports { fs: Fs }\nexport type Fs = { read(): string };\n';
    const entry = "export type { Ports } from './ports.types.ts';\n";
    // ACT
    const fromTypes = await run('packages/kernel/src/ports.types.ts', types, WORKSPACE_CONFIG);
    const fromEntry = await run('packages/kernel/src/index.ts', entry, WORKSPACE_CONFIG);
    // ASSERT
    expect([...fromTypes, ...fromEntry]).toEqual([]);
  });
});

describe('failure cases', () => {
  it('judges a file under a packageGlob written with a leading ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['packages/*/src/**/*.ts'], packageGlob: ['./packages/kernel/src/'] });
    // ACT
    const violations = await run('packages/kernel/src/lib/shape.ts', 'export interface Shape { a: 1 }\n', config);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HMOD-003 [hmod-types-placement])');
  });

  it.each([
    ['src/packages/billing/lib/total.pure.ts', 'export interface Total { a: 1 }'],
    ['src/packages/billing/lib/total.pure.ts', 'export type Total = number;'],
    ['src/packages/billing/lib/total.pure.ts', 'export enum Kind { A }'],
    ['src/packages/billing/lib/invoice.types.ts', 'export const zero = 0;'],
    ['src/packages/billing/lib/invoice.types.ts', "import { money } from './money.pure';"],
    ['src/packages/loose.ts', 'export type Loose = number;'],
  ])('fails %s: %s', async (path, source) => {
    // ARRANGE
    const tag = '(HMOD-003 [hmod-types-placement])';
    // ACT
    const violations = await run(path, source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });

  it.each([
    ['packages/verify/src/plan/plans.pure.ts', 'export interface Plan { a: 1 }'],
    ['packages/verify/src/index.ts', 'export type Command = string;'],
    ['packages/kernel/src/ports.types.ts', 'export const DEFAULT_CAPACITY = 7;'],
    ['packages/kernel/src/ports.types.ts', "import { clock } from './clock.impure.ts';"],
  ])('fails %s: %s in a workspace layout', async (path, source) => {
    // ARRANGE
    const tag = '(HMOD-003 [hmod-types-placement])';
    // ACT
    const violations = await run(path, source, WORKSPACE_CONFIG);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores test files and files outside src/packages/', async () => {
    // ARRANGE
    const source = 'export interface Fixture { a: 1 }';
    // ACT
    const inTest = await run('src/packages/billing/lib/total.test.ts', source);
    const outside = await run('src/other.ts', source);
    // ASSERT
    expect([...inTest, ...outside]).toEqual([]);
  });

  it('ignores a package that packageGlob does not name', async () => {
    // ARRANGE
    const source = 'export interface Plan { a: 1 }';
    // ACT
    const violations = await run('packages/ghost/src/plan/plans.pure.ts', source, WORKSPACE_CONFIG);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips a file that an adrExemptions glob names', async () => {
    // ARRANGE
    const config = JSON.stringify({
      sourceGlobs: ['packages/*/src/**/*.ts'],
      packageGlob: ['packages/host/src'],
      adrExemptions: { 'HMOD-003': ['packages/host/src/memory-fs.ts'] },
    });
    // ACT
    const violations = await run('packages/host/src/memory-fs.ts', 'export interface MemoryTime { a: 1 }', config);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
