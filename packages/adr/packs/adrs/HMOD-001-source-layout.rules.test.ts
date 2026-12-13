/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-001-source-layout.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['hmod-source-layout'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts', 'scripts/**/*.ts'] });

const WORKSPACE_CONFIG = JSON.stringify({
  sourceGlobs: ['packages/*/src/**/*.ts', 'scripts/**/*.ts'],
  packageGlob: ['packages/verify/src', 'packages/markdown/src/packages/*'],
});

const run = async (paths: string[], config = CONFIG) => {
  const files = Object.fromEntries(paths.map((path) => [path, 'export {};\n']));
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': config, ...files });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes files inside kebab-case Packages', async () => {
    // ARRANGE
    const paths = ['src/packages/price-engine/index.ts', 'src/packages/price-engine/lib/round.pure.ts'];
    // ACT
    const violations = await run(paths);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it.each([
    'packages/verify/src/index.ts',
    'packages/verify/src/plan/plans.pure.ts',
    'packages/markdown/src/packages/foundation/index.ts',
    'packages/markdown/src/packages/foundation/lib/read.impure.ts',
  ])('passes %s in a workspace layout', async (path) => {
    // ARRANGE
    const paths = [path];
    // ACT
    const violations = await run(paths, WORKSPACE_CONFIG);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads a single glob given as a string', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['packages/*/src/**/*.ts'], packageGlob: 'packages/*/src' });
    // ACT
    const violations = await run(['packages/verify/src/plan/plans.pure.ts'], config);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads packageGlob entries written with a leading ./ or a trailing /', async () => {
    // ARRANGE
    const config = JSON.stringify({
      sourceGlobs: ['packages/*/src/**/*.ts'],
      packageGlob: ['./packages/verify/src', 'packages/markdown/src/packages/*/'],
    });
    const paths = ['packages/verify/src/index.ts', 'packages/markdown/src/packages/foundation/index.ts'];
    // ACT
    const violations = await run(paths, config);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(['src/index.ts', 'src/packages/index.ts', 'src/lib/thing.ts', 'src/packages/PriceEngine/index.ts'])(
    'fails %s',
    async (path) => {
      // ARRANGE
      const tag = '(HMOD-001 [hmod-source-layout])';
      // ACT
      const violations = await run([path]);
      // ASSERT
      expect(messagesOf(violations)).toContain(tag);
    },
  );

  it('fails a file beside the Packages when packageGlob is written with a leading ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ sourceGlobs: ['packages/*/src/**/*.ts'], packageGlob: ['./packages/verify/src'] });
    // ACT
    const violations = await run(['packages/ghost/src/index.ts'], config);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HMOD-001 [hmod-source-layout])');
  });

  it.each([
    'packages/markdown/src/index.ts',
    'packages/ghost/src/index.ts',
    'packages/markdown/src/packages/Foundation/index.ts',
    'packages/markdown/src/packages/stray.ts',
  ])('fails %s in a workspace layout', async (path) => {
    // ARRANGE
    const tag = '(HMOD-001 [hmod-source-layout])';
    // ACT
    const violations = await run([path], WORKSPACE_CONFIG);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('leaves governed files outside src/ alone', async () => {
    // ARRANGE
    const paths = ['scripts/release.ts'];
    // ACT
    const violations = await run(paths);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('uses the default Package glob when packageGlob is absent, and fails on one that is empty or not a glob', async () => {
    // ARRANGE
    const absent = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });
    const broken = [{ packageGlob: [] }, { packageGlob: 7 }].map((extra) =>
      JSON.stringify({ sourceGlobs: ['src/**/*.ts'], ...extra }),
    );
    const expected = 'harness.config.json: "packageGlob" must be a folder glob or a non-empty list of them';
    // ACT
    const verdict = [
      (await run(['src/packages/billing/index.ts'], absent)).length,
      (await run(['src/index.ts'], absent)).length,
    ];
    const errors = await Promise.all(broken.map((config) => run(['src/index.ts'], config).catch((error) => error)));
    // ASSERT
    expect(verdict).toEqual([0, 1]);
    expect(errors.map((error) => (error as Error).message)).toEqual([expected, expected]);
  });

  it('skips a file that an adrExemptions glob names', async () => {
    // ARRANGE
    const config = JSON.stringify({
      sourceGlobs: ['packages/*/src/**/*.ts'],
      packageGlob: ['packages/verify/src'],
      adrExemptions: { 'HMOD-001': ['packages/markdown/src/*.ts'] },
    });
    // ACT
    const violations = await run(['packages/markdown/src/index.ts'], config);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
