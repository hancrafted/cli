/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-002-file-classifiers-and-names.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['hmod-file-names'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const WORKSPACE_CONFIG = JSON.stringify({
  sourceGlobs: ['packages/*/src/**/*.ts'],
  packageGlob: ['packages/verify/src', 'packages/markdown/src/packages/*'],
});

const run = async (path: string, config = CONFIG) => {
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': config, [path]: 'export {};\n' });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it.each([
    'src/packages/billing/index.ts',
    'src/packages/billing/invoice-total.ts',
    'src/packages/billing/lib/round.pure.ts',
    'src/packages/billing/lib/store.impure.ts',
    'src/packages/billing/lib/invoice.types.ts',
    'src/packages/billing/lib/round.test.ts',
    'src/packages/billing/lib/round.slow.test.ts',
    'src/packages/billing/tests/checkout.build.test.ts',
    'src/packages/billing/lib/pay.live.test.ts',
    'src/packages/billing/tests/checkout.acceptance.test.ts',
    'src/packages/billing/lib/memory-store.testing.ts',
  ])('passes %s', async (path) => {
    // ARRANGE
    const expected: unknown[] = [];
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(violations).toEqual(expected);
  });

  it.each([
    'packages/verify/src/index.ts',
    'packages/verify/src/contract.ts',
    'packages/verify/src/plan/plans.pure.ts',
    'packages/verify/src/plan/plans.test.ts',
    'packages/verify/src/schedule/run-plan.impure.ts',
    'packages/markdown/src/packages/foundation/index.ts',
    'packages/markdown/src/packages/foundation/lib/read.impure.ts',
  ])('passes %s in a workspace layout', async (path) => {
    // ARRANGE
    const expected: unknown[] = [];
    // ACT
    const violations = await run(path, WORKSPACE_CONFIG);
    // ASSERT
    expect(violations).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('judges a file under a packageGlob written with a leading ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['packages/*/src/**/*.ts'], packageGlob: ['./packages/verify/src/'] });
    // ACT
    const violations = await run('packages/verify/src/plan/plans.ts', config);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HMOD-002 [hmod-file-names])');
  });

  it.each([
    'src/packages/billing/index.pure.ts',
    'src/packages/billing/lib/round.ts',
    'src/packages/billing/lib/round.pure.types.ts',
    'src/packages/billing/lib/store.adapter.ts',
    'src/packages/billing/lib/utils.pure.ts',
    'src/packages/billing/helpers/round.pure.ts',
    'src/packages/billing/lib/roundTotal.pure.ts',
  ])('fails %s', async (path) => {
    // ARRANGE
    const tag = '(HMOD-002 [hmod-file-names])';
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });

  it.each([
    'packages/verify/src/plan/plans.ts',
    'packages/verify/src/node-fs.pure.ts',
    'packages/verify/src/plan/plans.pure.types.ts',
    'packages/verify/src/utils/round.pure.ts',
    'packages/verify/src/plan/helpers.pure.ts',
    'packages/markdown/src/packages/utils/index.ts',
    'packages/markdown/src/packages/Foundation/index.ts',
    'packages/markdown/src/packages/foundation/lib/read.ts',
  ])('fails %s in a workspace layout', async (path) => {
    // ARRANGE
    const tag = '(HMOD-002 [hmod-file-names])';
    // ACT
    const violations = await run(path, WORKSPACE_CONFIG);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('skips a generated file at a Package root and below it', async () => {
    // ARRANGE
    const root = 'src/packages/billing/table.generated.ts';
    const below = 'src/packages/billing/lib/table.generated.ts';
    // ACT
    const violations = [...(await run(root)), ...(await run(below))];
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('leaves files outside src/packages/ to HMOD-001', async () => {
    // ARRANGE
    const path = 'src/loose.pure.types.ts';
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('judges only the name of a file directly beside the Package folders', async () => {
    // ARRANGE
    const tag = '(HMOD-002 [hmod-file-names])';
    // ACT
    const mechanism = await run('src/packages/utils.ts');
    const classified = await run('src/packages/loose.pure.types.ts');
    // ASSERT
    expect([messagesOf(mechanism).includes(tag), classified.length]).toEqual([true, 0]);
  });

  it('leaves a file beside the Packages to HMOD-001 in a workspace layout', async () => {
    // ARRANGE
    const path = 'packages/markdown/src/index.pure.types.ts';
    // ACT
    const violations = await run(path, WORKSPACE_CONFIG);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips a file that an adrExemptions glob names', async () => {
    // ARRANGE
    const config = JSON.stringify({
      sourceGlobs: ['packages/*/src/**/*.ts'],
      packageGlob: ['packages/kernel/src'],
      adrExemptions: { 'HMOD-002': ['packages/kernel/src/*.types.ts'] },
    });
    // ACT
    const violations = await run('packages/kernel/src/ports.types.ts', config);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
