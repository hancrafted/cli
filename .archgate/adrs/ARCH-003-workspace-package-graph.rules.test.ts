/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-003-workspace-package-graph.rules';

function makeCtx(files: Record<string, unknown>) {
  return fakeRuleContext(
    Object.fromEntries(Object.entries(files).map(([path, value]) => [path, JSON.stringify(value)])),
  );
}

const edges = ruleSet.rules['workspace-edges'];
const root = { workspaces: ['packages/kernel', 'packages/host', 'packages/cli'] };
const zones = {
  kernel: { files: ['packages/kernel/src/**'], mayImport: [] },
  host: { files: ['packages/host/src/**'], mayImport: ['kernel'] },
  'cli:pure': { files: ['packages/cli/src/**/*.pure.ts'], mayImport: ['kernel', 'cli'] },
  cli: { files: ['packages/cli/src/**'], mayImport: ['kernel', 'host', 'cli:pure'] },
};
const configOf = (zones: unknown) => ({ project: { zones } });
const manifest = (name: string, dependencies: Record<string, string> = {}) => ({ name, dependencies });

function repo(overrides: Record<string, unknown> = {}) {
  return makeCtx({
    'package.json': root,
    'hancrafted.config.yaml': configOf(zones),
    'packages/kernel/package.json': manifest('@x/kernel'),
    'packages/host/package.json': manifest('@x/host', { '@x/kernel': '*' }),
    'packages/cli/package.json': manifest('@x/cli', { '@x/kernel': '*', '@x/host': '*', chalk: '~5.0.0' }),
    ...overrides,
  });
}

describe('success cases', () => {
  it('passes allowed edges, folding a module zone such as cli:pure into its package', async () => {
    // ARRANGE
    const { ctx, violations } = repo();
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('lets cli depend on slots through its zone and its manifest', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/slots'] },
      'hancrafted.config.yaml': configOf({
        ...zones,
        slots: { files: ['packages/slots/src/**'], mayImport: ['kernel'] },
        cli: { files: ['packages/cli/src/**'], mayImport: ['kernel', 'host', 'slots'] },
      }),
      'packages/slots/package.json': manifest('@x/slots', { '@x/kernel': '*' }),
      'packages/cli/package.json': manifest('@x/cli', { '@x/kernel': '*', '@x/host': '*', '@x/slots': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

const withTestZone = (mayImport: string[]) =>
  configOf({ ...zones, 'host:test': { files: ['packages/host/src/**/*.test.ts'], mayImport } });

describe('failure cases', () => {
  it('fails a test zone that reaches a package outside its package edges, other than host', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'hancrafted.config.yaml': withTestZone(['kernel', 'cli']) });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ message: expect.stringContaining("reach 'cli'") })]);
  });

  it('fails a non-test zone that allows host even when the package has a test zone that does', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'hancrafted.config.yaml': configOf({
        ...zones,
        kernel: { files: ['packages/kernel/src/**'], mayImport: ['host'] },
        'kernel:test': { files: ['packages/kernel/src/**/*.test.ts'], mayImport: ['host'] },
      }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ message: expect.stringContaining("'kernel' reach 'host'") }),
    ]);
  });

  it('fails a devDependency on host in a package with no test zone that allows it', async () => {
    // ARRANGE
    const verify = { name: '@x/verify', devDependencies: { '@x/host': '*' } };
    const { ctx, violations } = repo({
      'package.json': { workspaces: ['packages/kernel', 'packages/host', 'packages/cli', 'packages/verify'] },
      'hancrafted.config.yaml': configOf({
        ...zones,
        verify: { files: ['packages/verify/src/**'], mayImport: ['kernel'] },
      }),
      'packages/verify/package.json': verify,
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ file: 'packages/verify/package.json' })]);
  });

  it('fails a dependency on a workspace package the zones do not allow', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'packages/host/package.json': manifest('@x/host', { '@x/cli': '*' }) });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/host/package.json', message: expect.stringContaining("'@x/cli'") }),
    ]);
  });

  it('fails a workspace package with no zone', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/slots'] },
      'packages/slots/package.json': manifest('@x/slots'),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.message)).toEqual([expect.stringContaining("Workspace 'slots' has no zone")]);
  });

  it('fails an edge the zones allow but the ARCH-003 edge list forbids', async () => {
    // ARRANGE
    const widened = { ...zones, host: { files: ['packages/host/src/**'], mayImport: ['kernel', 'cli'] } };
    const { ctx, violations } = repo({
      'hancrafted.config.yaml': configOf(widened),
      'packages/host/package.json': manifest('@x/host', { '@x/cli': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({
        file: 'hancrafted.config.yaml',
        message: expect.stringContaining("'host' reach 'cli'"),
      }),
      expect.objectContaining({ file: 'packages/host/package.json', message: expect.stringContaining("'@x/cli'") }),
    ]);
  });

  it('fails a domain that reaches slots, which only cli may, in its zone and in its manifest', async () => {
    // ARRANGE
    const slotted = {
      ...zones,
      slots: { files: ['packages/slots/src/**'], mayImport: ['kernel'] },
      verify: { files: ['packages/verify/src/**'], mayImport: ['kernel', 'slots'] },
    };
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/slots', 'packages/verify'] },
      'hancrafted.config.yaml': configOf(slotted),
      'packages/slots/package.json': manifest('@x/slots', { '@x/kernel': '*' }),
      'packages/verify/package.json': manifest('@x/verify', { '@x/kernel': '*', '@x/slots': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({
        file: 'hancrafted.config.yaml',
        message: expect.stringContaining("'verify' reach 'slots'"),
      }),
      expect.objectContaining({ file: 'packages/verify/package.json', message: expect.stringContaining("'@x/slots'") }),
    ]);
  });

  it('fails a workspace package that is not in the ARCH-003 edge list', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/stray'] },
      'hancrafted.config.yaml': configOf({ ...zones, stray: { files: ['packages/stray/src/**'], mayImport: [] } }),
      'packages/stray/package.json': manifest('@x/stray'),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.message)).toEqual([
      expect.stringContaining("Workspace 'stray' is not in the ARCH-003 edge list"),
    ]);
  });

  it('fails a workspace whose manifest cannot be read instead of treating it as empty', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'package.json': { workspaces: [...root.workspaces, 'packages/markdown'] } });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/markdown/package.json', message: expect.stringContaining('missing') }),
    ]);
  });

  it('fails a manifest that is not a JSON object', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'packages/host/package.json': ['@x/cli'] });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.file)).toEqual(['packages/host/package.json']);
  });

  it.each([
    ['another key for the zones', { project: { zone: zones } }],
    ['no project section', { adr: {} }],
    ['an empty file', null],
  ])('fails a config with %s', async (_, config) => {
    // ARRANGE
    const { ctx, violations } = repo({ 'hancrafted.config.yaml': config });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'hancrafted.config.yaml', message: expect.stringContaining('project.zones') }),
    ]);
  });

  it('fails when hancrafted.config.yaml is missing', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'package.json': { workspaces: [] } });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.file)).toEqual(['hancrafted.config.yaml']);
  });

  it('fails when the root package.json cannot be read', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'hancrafted.config.yaml': configOf(zones) });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.file)).toEqual(['package.json']);
  });
});

describe('edge cases', () => {
  it('lets a package test against host through a test zone and a devDependency, nothing more', async () => {
    // ARRANGE
    const verify = { name: '@x/verify', dependencies: { '@x/kernel': '*' }, devDependencies: { '@x/host': '*' } };
    const { ctx, violations } = repo({
      'package.json': { workspaces: ['packages/kernel', 'packages/host', 'packages/cli', 'packages/verify'] },
      'hancrafted.config.yaml': configOf({
        ...zones,
        verify: { files: ['packages/verify/src/**'], mayImport: ['kernel'] },
        'verify:test': { files: ['packages/verify/src/**/*.test.ts'], mayImport: ['kernel', 'host', 'verify'] },
      }),
      'packages/verify/package.json': verify,
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('expands a glob workspace entry and checks every package it matches', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: ['packages/*'] },
      'packages/host/package.json': manifest('@x/host', { '@x/cli': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'packages/host/package.json', message: expect.stringContaining("'@x/cli'") }),
    ]);
  });

  it('counts devDependencies as edges', async () => {
    // ARRANGE
    const kernel = { name: '@x/kernel', devDependencies: { '@x/host': '*' } };
    const { ctx, violations } = repo({ 'packages/kernel/package.json': kernel });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.message)).toEqual([expect.stringContaining('(ARCH-003 [workspace-edges])')]);
  });

  it('ignores a package that is not a workspace member', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'packages/init/package.json': manifest('@x/init', { '@x/cli': '*' }) });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
