/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './ARCH-006-update-manifest-and-ownership-policies.rules';
import { fakeRuleContext } from '../rule-context.testing';

const ADR_PATH = '.archgate/adrs/ARCH-006-update-manifest-and-ownership-policies.md';
const UPDATE = 'packages/init/src/update';

const ADR = [
  'The schema number is `1`.',
  'The top-level fields MUST be exactly: `schema`, `writer`, `parts`, `labels`. `writer` is a version.',
  "A part record's fields MUST be exactly: `policy`, `digest`, `comment`.",
  'The recorded policies MUST be exactly: `tool`, `seed`, `union`, `kept`.',
  'The policies MUST be exactly: `tool`, `seed`, `union`.',
  'The decisions MUST be exactly: `none`, `create`, `replace`, `delete`, `conflict`, `offer`, `leave`.',
].join('\n');

const PARSER = [
  "const WRITTEN_POLICIES: readonly unknown[] = ['tool', 'seed', 'union'];",
  "rejectUnknown(raw, ['policy', 'digest', 'comment'], `${key}: `);",
  "rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels'], '');",
].join('\n');

const FILES: Record<string, string> = {
  [ADR_PATH]: ADR,
  [`${UPDATE}/manifest.pure.ts`]: PARSER,
  [`${UPDATE}/manifest.types.ts`]: 'export interface Manifest { readonly schema: 1; }',
  [`${UPDATE}/part.types.ts`]: "export type Policy = 'tool' | 'seed' | 'union';",
  [`${UPDATE}/decide.types.ts`]: [
    "export type Decision = { readonly do: 'none' }",
    "  | { readonly do: 'create' | 'replace' | 'delete' }",
    "  | { readonly do: 'conflict'; readonly why: 'edited' }",
    "  | { readonly do: 'offer' }",
    "  | { readonly do: 'leave' };",
  ].join('\n'),
  [`${UPDATE}/manifest-compat.test.ts`]: 'const shape = { schema: 1, writer: "0.2.0" };',
};

const withFile = (path: string, text: string) => fakeRuleContext({ ...FILES, [path]: text });

const schemaRule = ruleSet.rules['manifest-schema-matches-adr'];
const decideRule = ruleSet.rules['decide-vocabulary-matches-adr'];
const compatRule = ruleSet.rules['manifest-compat-fixtures'];

describe('success cases', () => {
  it.each([
    ['manifest-schema-matches-adr', schemaRule],
    ['decide-vocabulary-matches-adr', decideRule],
    ['manifest-compat-fixtures', compatRule],
  ] as const)('passes %s when the code and the ADR agree', async (_name, rule) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(FILES);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a top-level field the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(
      `${UPDATE}/manifest.pure.ts`,
      PARSER.replace("'labels'], ''", "'labels', 'writtenAt'], ''"),
    );
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/manifest.pure.ts` })]);
    expect(violations[0]?.message).toContain('writtenAt');
  });

  it('fails a recorded policy the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(
      `${UPDATE}/manifest.pure.ts`,
      PARSER.replace("'union']", "'union', 'pinned']"),
    );
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });

  it('fails a schema number the ADR does not state', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(
      `${UPDATE}/manifest.types.ts`,
      'export interface Manifest { readonly schema: 2; }',
    );
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/manifest.types.ts` })]);
  });

  it('fails a decision the ADR does not list', async () => {
    // ARRANGE
    const added = FILES[`${UPDATE}/decide.types.ts`].replace("'leave'", "'skip'");
    const { ctx, violations } = withFile(`${UPDATE}/decide.types.ts`, added);
    // ACT
    await decideRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/decide.types.ts` })]);
  });

  it('fails a policy the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(
      `${UPDATE}/part.types.ts`,
      "export type Policy = 'tool' | 'seed' | 'union' | 'pin';",
    );
    // ACT
    await decideRule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });

  it('fails when the compatibility test holds no fixture for the schema', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(`${UPDATE}/manifest-compat.test.ts`, 'const shape = { schema: 0 };');
    // ACT
    await compatRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/manifest-compat.test.ts` })]);
  });
});

describe('edge cases', () => {
  it('fails once when the ADR file is missing', async () => {
    // ARRANGE
    const { [ADR_PATH]: _missing, ...without } = FILES;
    const { ctx, violations } = fakeRuleContext(without);
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: ADR_PATH })]);
  });

  it('fails when the parser file is missing', async () => {
    // ARRANGE
    const { [`${UPDATE}/manifest.pure.ts`]: _missing, ...without } = FILES;
    const { ctx, violations } = fakeRuleContext(without);
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations.length).toBeGreaterThan(0);
  });
});
