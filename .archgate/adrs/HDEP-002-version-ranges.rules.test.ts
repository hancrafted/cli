/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HDEP-002-version-ranges.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const ranges = ruleSet.rules['dependency-range-form'];
const npmrc = ruleSet.rules['npmrc-save-prefix'];
const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'x', devDependencies: deps });
const root = (workspaces: unknown) => JSON.stringify({ name: 'root', private: true, workspaces });
const member = (name: string, deps: Record<string, string> = {}) => JSON.stringify({ name, dependencies: deps });

describe('success cases', () => {
  it('passes tilde ranges and exact pins', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'package.json': pkg({ a: '~1.2.3', b: '1.2.3', c: '~7.1.0-beta' }) });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes * for a dependency that names a workspace package', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': root(['packages/*']),
      'packages/kernel/package.json': member('@scope/kernel'),
      'packages/host/package.json': member('@scope/host', { '@scope/kernel': '*' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it.each(['workspace:*', 'workspace:^', 'workspace:~'])(
    'passes %s for a dependency that names a workspace package',
    async (spec) => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({
        'package.json': root(['packages/*']),
        'packages/kernel/package.json': member('@scope/kernel'),
        'packages/host/package.json': member('@scope/host', { '@scope/kernel': spec }),
      });
      // ACT
      await ranges.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    },
  );

  it('passes a catalog: reference whose range the catalog pins', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': pkg({ a: 'catalog:', b: 'catalog:react' }),
      'pnpm-workspace.yaml': JSON.stringify({ catalog: { a: '~1.2.3' }, catalogs: { react: { b: '19.0.0' } } }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes a catalog: reference whose range the yarn catalogs of .yarnrc.yml pin', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': pkg({ a: 'catalog:', b: 'catalog:react' }),
      '.yarnrc.yml': JSON.stringify({ catalog: { a: '~1.2.3' }, catalogs: { react: { b: '19.0.0' } } }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads the workspace members from pnpm-workspace.yaml', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': JSON.stringify({ name: 'root', private: true }),
      'pnpm-workspace.yaml': JSON.stringify({ packages: ['libs/*', '!libs/old'] }),
      'libs/a/package.json': member('a', { left: '^1.0.0' }),
      'libs/old/package.json': member('old', { left: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['libs/a/package.json']);
  });

  it.each([
    ['pnpm', { packageManager: 'pnpm@10.0.0' }, {}],
    ['npm', { packageManager: 'npm@11.0.0' }, { 'yarn.lock': '' }],
  ])('still asks %s for save-prefix=~ in .npmrc', async (_manager, manifest, extra) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'package.json': JSON.stringify(manifest), ...extra });
    // ACT
    await npmrc.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HDEP-002 [npmrc-save-prefix])');
  });

  it('passes an .npmrc with save-prefix=~', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ '.npmrc': '# harness:begin\nsave-prefix=~\n# harness:end\n' });
    // ACT
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(['^1.2.3', '*', 'latest', '>=1', 'github:a/b', 'file:../x'])('fails the range %s', async (range) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'package.json': pkg({ a: range }) });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HDEP-002 [dependency-range-form])');
  });

  it('fails a caret range and a * for an outside package in a workspace manifest', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': root(['packages/*']),
      'packages/kernel/package.json': member('@scope/kernel'),
      'packages/host/package.json': member('@scope/host', { '@scope/kernel': '*', left: '*', right: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual([
      'packages/host/package.json',
      'packages/host/package.json',
    ]);
    expect(messagesOf(violations)).toContain("dependencies.left uses '*'");
    expect(messagesOf(violations)).toContain("dependencies.right uses '^1.0.0'");
  });

  it('fails workspace:* for a package outside the repository', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': root(['packages/*']),
      'packages/host/package.json': member('@scope/host', { left: 'workspace:*' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain("dependencies.left uses 'workspace:*'");
  });

  it('fails a loose range that a catalog pins, in pnpm-workspace.yaml and in the root package.json', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': JSON.stringify({
        name: 'root',
        catalog: { a: '^1.0.0' },
        workspaces: { catalogs: { x: { b: '*' } } },
      }),
      'pnpm-workspace.yaml': JSON.stringify({ catalog: { c: 'latest' }, catalogs: { react: { d: '>=1' } } }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.message.split(' uses ')[0])).toEqual([
      'catalog.a',
      'catalogs.x.b',
      'catalog.c',
      'catalogs.react.d',
    ]);
  });

  it('fails a loose range in the yarn catalogs of .yarnrc.yml, and names that file', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': JSON.stringify({ name: 'root', packageManager: 'yarn@4.10.0', dependencies: { a: 'catalog:' } }),
      '.yarnrc.yml': JSON.stringify({ catalog: { a: '^1.2.3' }, catalogs: { react: { b: 'latest' } } }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => [reported.file, reported.message.split(' uses ')[0]])).toEqual([
      ['.yarnrc.yml', 'catalog.a'],
      ['.yarnrc.yml', 'catalogs.react.b'],
    ]);
  });

  it('reports a .yarnrc.yml that does not parse', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': JSON.stringify({ name: 'root' }),
      '.yarnrc.yml': '{ nope',
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['.yarnrc.yml']);
    expect(messagesOf(violations)).toMatch(/not valid YAML/);
  });

  it('reports a pnpm-workspace.yaml that does not parse', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': JSON.stringify({ name: 'root' }),
      'pnpm-workspace.yaml': '{ nope',
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['pnpm-workspace.yaml']);
    expect(messagesOf(violations)).toMatch(/not valid YAML/);
  });

  it('fails a missing .npmrc and a caret prefix', async () => {
    // ARRANGE
    const missing = fakeRuleContext({});
    const caret = fakeRuleContext({ '.npmrc': 'save-prefix=^\n' });
    // ACT
    await npmrc.check(missing.ctx);
    await npmrc.check(caret.ctx);
    // ASSERT
    expect(messagesOf([...missing.violations, ...caret.violations])).toContain('(HDEP-002 [npmrc-save-prefix])');
    expect(caret.violations).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it.each([
    ['yarn declared', { 'package.json': JSON.stringify({ name: 'r', packageManager: 'yarn@4.5.0' }) }],
    ['bun declared', { 'package.json': JSON.stringify({ name: 'r', packageManager: 'bun@1.2.0' }) }],
    ['yarn.lock and no package manager declared', { 'package.json': '{}', 'yarn.lock': '' }],
    ['bun.lock and no package manager declared', { 'package.json': '{}', 'bun.lock': '' }],
  ])('leaves .npmrc alone when %s', async (_case, files) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips files the config exempts for HDEP-002', async () => {
    // ARRANGE
    const config = JSON.stringify({ adrExemptions: { 'HDEP-002': ['package.json', '.npmrc'] } });
    const { ctx, violations } = fakeRuleContext({
      'harness.config.json': config,
      'package.json': pkg({ a: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips a file that adrExemptions names with a leading ./', async () => {
    // ARRANGE
    const config = JSON.stringify({ adrExemptions: { 'HDEP-002': ['./package.json', './.npmrc'] } });
    const { ctx, violations } = fakeRuleContext({
      'harness.config.json': config,
      'package.json': pkg({ a: '^1.0.0' }),
      '.npmrc': 'save-prefix=^\n',
    });
    // ACT
    await ranges.check(ctx);
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads the workspaces of the object form and skips a negated folder', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': root({ packages: ['libs/*', '!libs/old'] }),
      'libs/a/package.json': member('a', { left: '^1.0.0' }),
      'libs/old/package.json': member('old', { left: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['libs/a/package.json']);
  });

  it('ignores a manifest that no workspace names and a workspace folder with no manifest', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': root(['packages/*', 'missing']),
      'tools/package.json': member('tools', { left: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips a workspace manifest the config exempts and reports invalid JSON in another', async () => {
    // ARRANGE
    const config = JSON.stringify({ adrExemptions: { 'HDEP-002': ['packages/a/package.json'] } });
    const { ctx, violations } = fakeRuleContext({
      'harness.config.json': config,
      'package.json': root(['packages/*']),
      'packages/a/package.json': member('a', { left: '^1.0.0' }),
      'packages/b/package.json': '{ nope',
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['packages/b/package.json']);
    expect(messagesOf(violations)).toMatch(/not valid JSON/);
  });

  it('reports invalid package.json JSON', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'package.json': '{ nope' });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/not valid JSON/);
  });
});
