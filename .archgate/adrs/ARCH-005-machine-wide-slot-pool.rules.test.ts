/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './ARCH-005-machine-wide-slot-pool.rules';

interface Reported {
  message: string;
  file?: string;
  line?: number;
}

function makeCtx(importers: readonly string[]) {
  const violations: Reported[] = [];
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: [],
    changedFiles: [],
    async grepFiles() {
      return importers.map((file, index) => ({ file, line: index + 1, column: 1, content: '' }));
    },
    report: {
      violation: (reported: Reported) => violations.push(reported),
      warning: () => undefined,
      info: () => undefined,
    },
  } as unknown as RuleContext;
  return { ctx, violations };
}

const seam = ruleSet.rules['slot-seam'];

describe('success cases', () => {
  it('passes the composition root, a cli test, a cli slow test and the slots package itself', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx([
      'packages/cli/src/lib/compose.impure.ts',
      'packages/cli/src/lib/pool-equivalence.test.ts',
      'packages/cli/src/lib/pool-capacity.slow.test.ts',
      'packages/slots/src/pool/slot-pool-disk.test.ts',
    ]);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails verify, eval and kernel files that import the pool, with their line', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx([
      'packages/verify/src/schedule/run-plan.impure.ts',
      'packages/eval/src/index.ts',
      'packages/kernel/src/slots.types.ts',
    ]);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/verify/src/schedule/run-plan.impure.ts', line: 1 }),
      expect.objectContaining({ file: 'packages/eval/src/index.ts', line: 2 }),
      expect.objectContaining({ file: 'packages/kernel/src/slots.types.ts', line: 3 }),
    ]);
    expect(violations[0]?.message).toContain('(ARCH-005 [slot-seam])');
  });

  it('fails a cli source file other than compose.impure.ts', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(['packages/cli/src/lib/lease-pool.impure.ts']);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it('fails a test file of a package other than cli', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(['packages/verify/src/command/verify-command.test.ts']);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });

  it('reports nothing when no file imports the pool', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx([]);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
