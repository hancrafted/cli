/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-006-update-manifest.rules';

const ADR_PATH = '.archgate/adrs/ARCH-006-update-manifest.md';
const UPDATE = 'packages/init/src/update';

const ADR = [
  'The schema number is `1`.',
  'The top-level fields MUST be exactly: `schema`, `writer`, `parts`, `labels`. `writer` is a version.',
  "A part record's fields MUST be exactly: `policy`, `digest`, `comment`.",
  'The recorded policies MUST be exactly: `tool`, `seed`, `union`, `kept`.',
  'The part key kinds MUST be exactly: `file`, `block`, `skill`. A key is `<kind>:<path>`.',
].join('\n');

const PARSER = [
  'const PART_KEY = /^(?:file|block|skill):./;',
  "const WRITTEN_POLICIES: readonly unknown[] = ['tool', 'seed', 'union'];",
  "rejectUnknown(raw, ['policy', 'digest', 'comment'], `${key}: `);",
  "rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels'], '');",
].join('\n');

const PART_TYPES = [
  "export type InFileLocator = { kind: 'block'; name: string } | { kind: 'skill'; name: string };",
  "export type Locator = { kind: 'file'; path: RelPath } | InFileLocator;",
].join('\n');

const FILES: Record<string, string> = {
  [ADR_PATH]: ADR,
  [`${UPDATE}/manifest.pure.ts`]: PARSER,
  [`${UPDATE}/manifest.types.ts`]: 'export interface Manifest { readonly schema: 1; }',
  [`${UPDATE}/part.types.ts`]: PART_TYPES,
};

const withFile = (path: string, text: string) => fakeRuleContext({ ...FILES, [path]: text });

const schemaRule = ruleSet.rules['manifest-schema-matches-adr'];

describe('success cases', () => {
  it('passes when the parser, the Locator type and the ADR agree', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(FILES);
    // ACT
    await schemaRule.check(ctx);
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

  it('fails a key kind the parser accepts and the ADR does not list', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(`${UPDATE}/manifest.pure.ts`, PARSER.replace('skill)', 'skill|tree)'));
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/manifest.pure.ts` })]);
    expect(violations[0]?.message).toContain('tree');
  });

  it('fails a locator kind the ADR does not list', async () => {
    // ARRANGE
    const added = PART_TYPES.replace("{ kind: 'file'; path: RelPath }", "{ kind: 'file' } | { kind: 'tree' }");
    const { ctx, violations } = withFile(`${UPDATE}/part.types.ts`, added);
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: `${UPDATE}/part.types.ts` })]);
  });

  it('fails a key kind the ADR dropped', async () => {
    // ARRANGE
    const { ctx, violations } = withFile(ADR_PATH, ADR.replace(', `skill`', ''));
    // ACT
    await schemaRule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(2);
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
