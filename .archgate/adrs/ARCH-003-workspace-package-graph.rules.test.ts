/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './ARCH-003-workspace-package-graph.rules';
import { fakeRuleContext } from '../rule-context.testing';

function makeCtx(files: Record<string, unknown>) {
  return fakeRuleContext(
    Object.fromEntries(Object.entries(files).map(([path, value]) => [path, JSON.stringify(value)])),
  );
}

const edges = ruleSet.rules['workspace-edges'];
const root = { workspaces: ['packages/kernel', 'packages/host', 'packages/cli'] };
const zoneGlobs = {
  kernel: { globs: ['packages/kernel/src/**'], allow: [] },
  host: { globs: ['packages/host/src/**'], allow: ['kernel'] },
  'cli:pure': { globs: ['packages/cli/src/**/*.pure.ts'], allow: ['kernel', 'cli'] },
  cli: { globs: ['packages/cli/src/**'], allow: ['kernel', 'host', 'cli:pure'] },
};
const manifest = (name: string, dependencies: Record<string, string> = {}) => ({ name, dependencies });

function repo(overrides: Record<string, unknown> = {}) {
  return makeCtx({
    'package.json': root,
    'harness.config.json': { zoneGlobs },
    'packages/kernel/package.json': manifest('@x/kernel'),
    'packages/host/package.json': manifest('@x/host', { '@x/kernel': '*' }),
    'packages/cli/package.json': manifest('@x/cli', { '@x/kernel': '*', '@x/host': '*', chalk: '~5.0.0' }),
    ...overrides,
  });
}

describe('success cases', () => {
  it('lets cli depend on issue, and issue on kernel alone', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/issue'] },
      'harness.config.json': {
        zoneGlobs: {
          ...zoneGlobs,
          issue: { globs: ['packages/issue/src/**'], allow: ['kernel'] },
          cli: { globs: ['packages/cli/src/**'], allow: ['kernel', 'host', 'issue'] },
        },
      },
      'packages/issue/package.json': manifest('@x/issue', { '@x/kernel': '*' }),
      'packages/cli/package.json': manifest('@x/cli', { '@x/kernel': '*', '@x/issue': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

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
      'harness.config.json': {
        zoneGlobs: {
          ...zoneGlobs,
          slots: { globs: ['packages/slots/src/**'], allow: ['kernel'] },
          cli: { globs: ['packages/cli/src/**'], allow: ['kernel', 'host', 'slots'] },
        },
      },
      'packages/slots/package.json': manifest('@x/slots', { '@x/kernel': '*' }),
      'packages/cli/package.json': manifest('@x/cli', { '@x/kernel': '*', '@x/host': '*', '@x/slots': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

const withTestZone = (allow: string[]) => ({
  zoneGlobs: { ...zoneGlobs, 'host:test': { globs: ['packages/host/src/**/*.test.ts'], allow } },
});

describe('failure cases', () => {
  it('reports an issue package that reaches host outside its tests', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/issue'] },
      'harness.config.json': {
        zoneGlobs: { ...zoneGlobs, issue: { globs: ['packages/issue/src/**'], allow: ['kernel', 'host'] } },
      },
      'packages/issue/package.json': manifest('@x/issue', { '@x/kernel': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map(({ file }) => file)).toEqual(['harness.config.json']);
  });

  it('fails a test zone that reaches a package outside its package edges, other than host', async () => {
    // ARRANGE
    const { ctx, violations } = repo({ 'harness.config.json': withTestZone(['kernel', 'cli']) });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([expect.objectContaining({ message: expect.stringContaining("reach 'cli'") })]);
  });

  it('fails a non-test zone that allows host even when the package has a test zone that does', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'harness.config.json': {
        zoneGlobs: {
          ...zoneGlobs,
          kernel: { globs: ['packages/kernel/src/**'], allow: ['host'] },
          'kernel:test': { globs: ['packages/kernel/src/**/*.test.ts'], allow: ['host'] },
        },
      },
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
      'harness.config.json': {
        zoneGlobs: { ...zoneGlobs, verify: { globs: ['packages/verify/src/**'], allow: ['kernel'] } },
      },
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
    const widened = { ...zoneGlobs, host: { globs: ['packages/host/src/**'], allow: ['kernel', 'cli'] } };
    const { ctx, violations } = repo({
      'harness.config.json': { zoneGlobs: widened },
      'packages/host/package.json': manifest('@x/host', { '@x/cli': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({ file: 'harness.config.json', message: expect.stringContaining("'host' reach 'cli'") }),
      expect.objectContaining({ file: 'packages/host/package.json', message: expect.stringContaining("'@x/cli'") }),
    ]);
  });

  it('fails a domain that reaches slots, which only cli may, in its zone and in its manifest', async () => {
    // ARRANGE
    const slotted = {
      ...zoneGlobs,
      slots: { globs: ['packages/slots/src/**'], allow: ['kernel'] },
      verify: { globs: ['packages/verify/src/**'], allow: ['kernel', 'slots'] },
    };
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/slots', 'packages/verify'] },
      'harness.config.json': { zoneGlobs: slotted },
      'packages/slots/package.json': manifest('@x/slots', { '@x/kernel': '*' }),
      'packages/verify/package.json': manifest('@x/verify', { '@x/kernel': '*', '@x/slots': '*' }),
    });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([
      expect.objectContaining({
        file: 'harness.config.json',
        message: expect.stringContaining("'verify' reach 'slots'"),
      }),
      expect.objectContaining({ file: 'packages/verify/package.json', message: expect.stringContaining("'@x/slots'") }),
    ]);
  });

  it('fails a workspace package that is not in the ARCH-003 edge list', async () => {
    // ARRANGE
    const { ctx, violations } = repo({
      'package.json': { workspaces: [...root.workspaces, 'packages/stray'] },
      'harness.config.json': { zoneGlobs: { ...zoneGlobs, stray: { globs: ['packages/stray/src/**'], allow: [] } } },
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

  it('fails when the root package.json cannot be read', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'harness.config.json': { zoneGlobs } });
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
      'harness.config.json': {
        zoneGlobs: {
          ...zoneGlobs,
          verify: { globs: ['packages/verify/src/**'], allow: ['kernel'] },
          'verify:test': { globs: ['packages/verify/src/**/*.test.ts'], allow: ['kernel', 'host', 'verify'] },
        },
      },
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
