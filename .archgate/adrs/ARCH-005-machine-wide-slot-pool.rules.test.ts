/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-005-machine-wide-slot-pool.rules';

function makeCtx(importers: readonly string[]) {
  const importOnLine = (line: number) =>
    `${'\n'.repeat(line - 1)}import { createSlotPool } from '@hancrafted/slots';\n`;
  return fakeRuleContext(Object.fromEntries(importers.map((file, index) => [file, importOnLine(index + 1)])));
}

const seam = ruleSet.rules['slot-seam'];

const INDEX = 'packages/slots/src/index.ts';

async function indexViolations(source: string) {
  const { ctx, violations } = fakeRuleContext({ [INDEX]: source });
  await seam.check(ctx);
  return violations;
}

describe('success cases', () => {
  it('passes an index that exports the pool, the slot command, its settings and types', async () => {
    // ARRANGE
    const source = [
      "export { createSlotCommand } from './command/slot-command.impure.ts';",
      "export { slotPool } from './pool/slot-pool.impure.ts';",
      "export { slotSettings } from './settings/slot-settings.pure.ts';",
      "export { SLOTS_SECTION, USER_SLOTS_SECTION } from './settings/slots-section.pure.ts';",
      "export type { PoolLimits } from './pool/pool.types.ts';",
    ].join('\n');
    // ACT
    const actual = await indexViolations(source);
    // ASSERT
    expect(actual).toEqual([]);
  });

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
  it('fails a fourth export of the slots package, listed, starred or declared', async () => {
    // ARRANGE
    const sources = [
      "export { slotCapacity } from './pool/capacity.pure.ts';",
      "export { slotPool, slotCapacity } from './pool/slot-pool.impure.ts';",
      "export { slotSettingsOf } from './settings/slot-settings.pure.ts';",
      "export { PROFILE_FIELDS } from './settings/slots-section.pure.ts';",
      "export * from './pool/slot-pool.impure.ts';",
      'export const limit = 4;',
      'export {',
    ];
    // ACT
    const actual = await Promise.all(sources.map(indexViolations));
    // ASSERT
    expect(actual.map((violations) => violations.length)).toEqual(sources.map(() => 1));
    expect(actual[0]?.[0]).toMatchObject({ file: INDEX, line: 1 });
  });

  it('fails verify, evals and kernel files that import the pool, with their line', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx([
      'packages/verify/src/schedule/run-plan.impure.ts',
      'packages/evals/src/index.ts',
      'packages/kernel/src/slots.types.ts',
    ]);
    // ACT
    await seam.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/verify/src/schedule/run-plan.impure.ts', line: 1 }),
      expect.objectContaining({ file: 'packages/evals/src/index.ts', line: 2 }),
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
