/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './ARCH-003-workspace-package-graph.rules';

interface Reported {
  message: string;
  file?: string;
}

function makeCtx(files: Record<string, unknown>) {
  const violations: Reported[] = [];
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: Object.keys(files),
    changedFiles: [],
    async readJSON(path: string) {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    report: {
      violation: (reported: Reported) => violations.push(reported),
      warning: () => undefined,
      info: () => undefined,
    },
  } as unknown as RuleContext;
  return { ctx, violations };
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
  it('passes allowed edges, folding a module zone such as cli:pure into its package', async () => {
    // ARRANGE
    const { ctx, violations } = repo();
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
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
    const { ctx, violations } = repo({ 'package.json': { workspaces: [...root.workspaces, 'packages/slots'] } });
    // ACT
    await edges.check(ctx);
    // ASSERT
    expect(violations.map((v) => v.message)).toEqual([expect.stringContaining("Workspace 'slots' has no zone")]);
  });
});

describe('edge cases', () => {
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
