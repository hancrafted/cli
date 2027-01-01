/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-007-update-manifest-compatibility-promise.rules';

const SHAPES = 'packages/init/src/update/manifest-shape.pure.ts';
const FIRST = 'packages/init/fixtures/inits/first.json';
const CURRENT = 'packages/init/fixtures/inits/current.json';

const pins = (...versions: string[]): string =>
  `export const MANIFEST_SHAPES = [${versions.map((version) => `{ version: '${version}', signature: 's' }`).join(', ')}];`;

const frozen = (writer: string, comment?: string): string =>
  JSON.stringify({
    files: {
      '.hancrafted/manifest.json': JSON.stringify({
        schema: 1,
        writer,
        parts: { 'block:AGENTS.md#a': { policy: 'tool', digest: 'd', ...(comment === undefined ? {} : { comment }) } },
      }),
    },
  });

const FILES: Record<string, string> = {
  [SHAPES]: pins('0.2.0'),
  [FIRST]: frozen('0.2.0'),
  [CURRENT]: frozen('0.2.0', 'html'),
};

const rule = ruleSet.rules['manifest-shape-pinned'];

describe('success cases', () => {
  it('passes when each pinned version has a frozen init and the first shape is frozen', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(FILES);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a pinned version no frozen init wrote', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ ...FILES, [SHAPES]: pins('0.2.0', '0.3.0') });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: SHAPES })]);
    expect(violations[0]?.message).toContain('0.3.0');
  });

  it('fails when the first manifest shape is no longer frozen', async () => {
    // ARRANGE
    const { [FIRST]: _dropped, ...without } = FILES;
    const { ctx, violations } = fakeRuleContext(without);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain('no comment style');
  });
});

describe('edge cases', () => {
  it('fails once when no shape is pinned', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ ...FILES, [SHAPES]: 'export const MANIFEST_SHAPES = [];' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });
});
