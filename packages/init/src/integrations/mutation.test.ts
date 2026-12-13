import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Facts } from '../plan/facts.types.ts';
import type { IntegrationId } from '../plan/plan.types.ts';
import { runHarness } from './run-harness.impure.ts';

const facts: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

const assets = treeAssets(sourceTreeRoot());

let cwd: AbsolutePath;

let installs: string[][];

const ports = () => {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) => {
    if (request.command === 'npm') installs.push([...request.args]);
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  return { ...real, proc: { ...real.proc, run } };
};

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-mutation-int-')) as AbsolutePath;
  installs = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const generate = (integrations: IntegrationId[]): Promise<unknown> =>
  runHarness(ports(), { integrations }, { cwd, facts, yes: true, version: '0.2.0' });

const scripts = (): Record<string, string> =>
  (JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;

describe('success cases', () => {
  describe('mutation integration', () => {
    it('adds the test:mutation script that runs the mutation subcommand', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(scripts()['test:mutation']).toBe('hancrafted verify mutation');
    });

    it('installs fallow and its type-aware companion at one version, with vite direct', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      const specs = installs.flat();
      const fallow = specs.find((spec) => spec.startsWith('fallow@'));
      expect(fallow).toBeDefined();
      expect(specs).toContain(`fallow-type-aware@${(fallow ?? '').split('@')[1]}`);
      expect(specs).toContain('vite');
    });

    it('writes the mutation runner config on top of the fast config', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      const config = readFileSync(join(cwd, 'vitest.mutation.config.ts'), 'utf8');
      expect(config).toContain("from './vitest.config.ts'");
      expect(config).toContain('testTimeout: Math.round(30_000 * timeoutScale)');
      expect(config).toContain("from './vitest.timeout-scale.ts'");
    });

    it('ignores the fallow cache folder in git', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(readFileSync(join(cwd, '.gitignore'), 'utf8')).toContain('.fallow/');
    });
  });
});

describe('failure cases', () => {
  describe('mutation integration', () => {
    it('adds no script when mutation is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(scripts()['test:mutation']).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('mutation integration', () => {
    it('writes no runner config when vitest is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(existsSync(join(cwd, 'vitest.mutation.config.ts'))).toBe(false);
    });
  });
});
