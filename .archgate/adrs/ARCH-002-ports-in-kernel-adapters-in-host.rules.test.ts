/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './ARCH-002-ports-in-kernel-adapters-in-host.rules';
import { fakeRuleContext } from '../rule-context.testing';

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
});
