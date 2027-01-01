/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-008-update-ownership-policies-and-decision-table.rules';

const ADR_PATH = '.archgate/adrs/ARCH-008-update-ownership-policies-and-decision-table.md';
const UPDATE = 'packages/init/src/update';
const DECIDE = `${UPDATE}/decide.types.ts`;

const ADR = [
  'The policies MUST be exactly: `tool`, `seed`, `union`. `tool` is replaced.',
  'The decisions MUST be exactly: `none`, `create`, `replace`, `conflict`.',
  'The conflict reasons MUST be exactly: `edited`, `reshaped`.',
  'The provenances MUST be exactly: `ours`, `absent`. Ours: the digest matches.',
].join('\n');

const DECIDE_TYPES = [
  "export type Provenance = 'absent' | 'ours';",
  "export type Decision = { readonly do: 'none' }",
  "  | { readonly do: 'create' | 'replace' }",
  "  | { readonly do: 'conflict'; readonly why: 'edited' | 'reshaped' };",
].join('\n');

const FILES: Record<string, string> = {
  [ADR_PATH]: ADR,
  [`${UPDATE}/part.types.ts`]: "export type Policy = 'tool' | 'seed' | 'union';",
  [DECIDE]: DECIDE_TYPES,
};

const withFile = (path: string, text: string) => fakeRuleContext({ ...FILES, [path]: text });

const rule = ruleSet.rules['decide-vocabulary-matches-adr'];

describe('success cases', () => {
  it('passes when the types and the ADR agree', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(FILES);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a decision the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(DECIDE, DECIDE_TYPES.replace("'none'", "'skip'"));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: DECIDE })]);
  });

  it('fails a conflict reason the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(DECIDE, DECIDE_TYPES.replace("'reshaped'", "'reshaped' | 'moved'"));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain('moved');
  });

  it('fails a provenance the ADR dropped', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(ADR_PATH, ADR.replace(', `absent`', ''));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });

  it('fails a policy the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(`${UPDATE}/part.types.ts`, "export type Policy = 'tool' | 'pin';");
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it('fails once when the ADR file is missing', async () => {
    // ARRANGE
    const { [ADR_PATH]: _missing, ...without } = FILES;
    const { ctx, violations } = fakeRuleContext(without);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: ADR_PATH })]);
  });
});
