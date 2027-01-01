/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-002-ports-in-kernel-adapters-in-host.rules';

type Kernel = Record<string, readonly string[]>;

function makeCtx(kernel: Kernel) {
  const files = Object.fromEntries(Object.keys(kernel).map((file) => [file, '']));
  const programs = Object.fromEntries(
    Object.entries(kernel).map(([file, types]): [string, EsTreeProgram] => [
      file,
      { type: 'Program', sourceType: 'module', body: types.map((type) => ({ type })) },
    ]),
  );
  return fakeRuleContext(files, { programs });
}

const rule = ruleSet.rules['kernel-types-only'];
const TAG = '(ARCH-002 [kernel-types-only])';

const KERNEL = 'packages/kernel/src/lib/pool.types.ts';
const imports = (names: string) => `import type { ${names} } from '@hancrafted/kernel';\n`;

async function interfaceMessages(files: Record<string, string>): Promise<string[]> {
  const { ctx, violations } = fakeRuleContext(files);
  await ruleSet.rules['kernel-interface-users'].check(ctx);
  return violations.map(({ message }) => message);
}

describe('success cases', () => {
  it('passes types files and an index whose types erase to an empty program', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/kernel/src/index.ts': [],
      'packages/kernel/src/ports.types.ts': [],
      'packages/kernel/src/slots.types.ts': [],
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes types files below src, in lib and deeper', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/kernel/src/index.ts': [],
      'packages/kernel/src/lib/ports.types.ts': [],
      'packages/kernel/src/lib/ports/clock.types.ts': [],
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it.each([
    [
      'two packages use',
      { 'packages/evals/src/a.ts': imports('Pool'), 'packages/verify/src/b.ts': imports('Fs, Pool') },
    ],
    [
      'an eval harness also uses',
      { 'packages/evals/evals/harness/a.ts': imports('Pool'), 'packages/verify/src/b.ts': imports('Pool') },
    ],
    ['host implements', { 'packages/host/src/pool.ts': imports('Pool') }],
  ])('passes an interface that %s', async (_name, users) => {
    // ARRANGE
    const files = { [KERNEL]: 'export interface Pool {}\n', ...users };
    // ACT
    const actual = await interfaceMessages(files);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(['packages/kernel/src/index.ts', 'packages/kernel/src/ports.types.ts'])(
    'fails a runtime statement in %s and names it',
    async (file) => {
      // ARRANGE
      const { ctx, violations } = makeCtx({ [file]: ['ExportNamedDeclaration'] });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        expect.objectContaining({ file, message: expect.stringContaining('ExportNamedDeclaration') }),
      ]);
    },
  );

  it.each([
    'packages/kernel/src/clock.ts',
    'packages/kernel/src/clock.impure.ts',
    'packages/kernel/src/ports.test.ts',
    'packages/kernel/src/lib/ports.ts',
    'packages/kernel/src/lib/index.ts',
    'packages/kernel/src/lib/ports.types.d.ts',
  ])('fails %s, which is neither a types file nor the entry', async (file) => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ [file]: [] });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file, message: expect.stringContaining(TAG) })]);
  });

  it('fails an interface with one user, even when a test of another package imports it', async () => {
    // ARRANGE
    const files = {
      [KERNEL]: 'export interface Pool {}\n',
      'packages/evals/src/a.ts': imports('Pool'),
      'packages/verify/src/b.test.ts': imports('Pool'),
    };
    // ACT
    const actual = await interfaceMessages(files);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining("'Pool' is in kernel, but it has one user, 'evals'")]);
  });

  it.each([
    ['an interface', 'export interface Pool {}\n'],
    ['an object type', 'export type Pool = { size: number };\n'],
    ['a generic object type', 'export type Pool<Unit> = { size: Unit };\n'],
    ['a readonly object type', 'export type Pool =\n  Readonly<{ size: number }>;\n'],
    ['an interface that only names itself', 'export interface Pool { parent: Pool }\n'],
  ])('fails %s without a user', async (_name, source) => {
    // ARRANGE
    const files = { [KERNEL]: source };
    // ACT
    const actual = await interfaceMessages(files);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining('it has no user')]);
  });
});

describe('edge cases', () => {
  it('reads nothing outside packages/kernel/src', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'packages/host/src/node-fs.ts': ['FunctionDeclaration'] });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('judges each file once when several fail', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/kernel/src/a.ts': ['FunctionDeclaration'],
      'packages/kernel/src/b.types.ts': ['VariableDeclaration'],
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual([
      'packages/kernel/src/a.ts',
      'packages/kernel/src/b.types.ts',
    ]);
  });

  it('passes an interface that is part of another one', async () => {
    // ARRANGE
    const kernel = 'export interface Size {}\nexport interface Pool { size: Size }\n';
    const files = { [KERNEL]: kernel, 'packages/host/src/pool.ts': imports('Pool') };
    // ACT
    const actual = await interfaceMessages(files);
    // ASSERT
    expect(actual).toEqual([]);
  });
});
