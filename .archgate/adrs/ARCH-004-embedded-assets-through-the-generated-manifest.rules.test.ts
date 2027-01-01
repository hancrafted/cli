/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-004-embedded-assets-through-the-generated-manifest.rules';

const WORKSPACES = ['packages/kernel', 'packages/host', 'packages/adr', 'packages/cli'];

function makeCtx(sources: Record<string, string>, root: unknown = { workspaces: WORKSPACES }) {
  return fakeRuleContext(root === null ? sources : { ...sources, 'package.json': JSON.stringify(root) });
}

const rule = ruleSet.rules['no-self-relative-reads'];
const READ_URL = "const here = new URL('.', import.meta.url);";
const READ_DIRNAME = "const here = join(import.meta.dirname, 'packs');";

describe('success cases', () => {
  it('passes host, a test file and a pack asset that read their own location', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/host/src/source-tree.ts': READ_DIRNAME,
      'packages/adr/src/catalog/shipped-packs.test.ts': READ_URL,
      'packages/adr/packs/adrs/HCODE-003-comments.rules.test.ts': READ_URL,
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes source that reads no import.meta member of its location', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/cli/src/main.ts': 'const mode = import.meta.env; const found = import.meta.resolve("x");',
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a domain package that reads import.meta.url, with its line', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'packages/adr/src/catalog/catalog.impure.ts': `\n${READ_URL}` });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/adr/src/catalog/catalog.impure.ts', line: 2 }),
    ]);
    expect(violations[0]?.message).toContain('import.meta.url');
    expect(violations[0]?.message).toContain('(ARCH-004 [no-self-relative-reads])');
  });

  it('fails import.meta.dirname and import.meta.filename in cli and in scripts', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'packages/cli/src/main.ts': READ_DIRNAME,
      'scripts/gen-embedded.ts': 'const here = import.meta.filename;',
    });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((violation) => violation.file)).toEqual([
      'packages/cli/src/main.ts',
      'scripts/gen-embedded.ts',
    ]);
  });

  it('fails when the root package.json cannot be read', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({}, null);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: 'package.json' })]);
  });
});

describe('edge cases', () => {
  it('searches every workspace named in package.json, tooling and scripts, and no other folder', async () => {
    // ARRANGE
    const named = [
      'packages/kernel/src/a.ts',
      'packages/adr/src/b.ts',
      'packages/cli/src/c.ts',
      'tooling/release/g.ts',
      'scripts/d.ts',
    ];
    const unnamed = ['packages/evals/src/e.ts', 'tools/f.ts'];
    const { ctx, violations } = makeCtx(Object.fromEntries([...named, ...unnamed].map((file) => [file, READ_URL])));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map((violation) => violation.file)).toEqual(named);
  });

  it('fails a read in a file whose name only resembles a test', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'packages/kernel/src/test-helper.ts': READ_URL });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });

  it('reports nothing for a package.json without workspaces', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'scripts/x.ts': 'export {};' }, {});
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
