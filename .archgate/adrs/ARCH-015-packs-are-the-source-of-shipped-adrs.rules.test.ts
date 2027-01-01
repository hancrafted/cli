/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-015-packs-are-the-source-of-shipped-adrs.rules';

const MANIFEST = {
  domains: { 'harness-code': 'HCODE' },
  packs: [{ id: 'core', adrs: ['HCODE-001'] }],
  history: ['HCODE-001-lint'],
};

async function messages(adrs: readonly string[], history: readonly string[] = MANIFEST.history): Promise<string[]> {
  const files = Object.fromEntries(adrs.map((stem) => [`.archgate/adrs/${stem}.md`, '']));
  const manifest = JSON.stringify({ ...MANIFEST, history });
  const { ctx, violations } = fakeRuleContext({ ...files, 'packages/adr/packs/packs.json': manifest });
  await ruleSet.rules['pack-domains'].check(ctx);
  return violations.map(({ message }) => message);
}

describe('success cases', () => {
  it('passes a shipped ADR, an ADR of this repository and the one exception', async () => {
    // ARRANGE
    const adrs = ['HCODE-001-lint', 'ARCH-001-binary', 'HCODE-006-debt'];
    // ACT
    const actual = await messages(adrs);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails an ADR in the domain of a pack that no pack lists', async () => {
    // ARRANGE
    const adrs = ['HCODE-007-own'];
    // ACT
    const actual = await messages(adrs);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining("'HCODE-007' uses the domain of a pack")]);
  });

  it('fails an ADR of this repository in the history, which would delete it in other projects', async () => {
    // ARRANGE
    const adrs = ['ARCH-001-binary'];
    const history = ['HCODE-001-lint', 'ARCH-001-binary'];
    // ACT
    const actual = await messages(adrs, history);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining("names 'ARCH-001-binary', which no pack may ship")]);
  });
});

describe('edge cases', () => {
  it('fails a history entry whose file is gone, and passes only the two old GEN entries', async () => {
    // ARRANGE
    const history = ['GEN-001-adr', 'GEN-003-own', 'ARCH-099-gone'];
    // ACT
    const actual = await messages([], history);
    // ASSERT
    expect(actual).toEqual([
      expect.stringContaining("names 'GEN-003-own'"),
      expect.stringContaining("names 'ARCH-099-gone'"),
    ]);
  });

  it('fails the exception too when the history names it', async () => {
    // ARRANGE
    const adrs = ['HCODE-006-debt'];
    const history = ['HCODE-006-debt'];
    // ACT
    const actual = await messages(adrs, history);
    // ASSERT
    expect(actual).toHaveLength(1);
  });
});
