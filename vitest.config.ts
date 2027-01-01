import { resolve } from 'node:path';

import { configDefaults, defineConfig } from 'vitest/config';

import { shardFrom } from './scripts/ci-shard.ts';
import { timeoutScaleFrom } from './scripts/timeout-scale.ts';

const workspaces = ['kernel', 'host', 'config', 'slots', 'verify', 'markdown', 'adr', 'init', 'cli'];
const timeoutScale = timeoutScaleFrom(process.env.HANCRAFTED_TIMEOUT_SCALE);
for (const name of ['EVALS_LIVE', 'HANCRAFTED_LIVE']) delete process.env[name];
const shard = shardFrom(process.env);
delete process.env.CI_SHARD;

export default defineConfig({
  test: {
    ...shard,
    coverage: { provider: 'v8' },
    projects: [
      ...workspaces.map((name) => ({
        test: {
          name,
          root: `./packages/${name}`,
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'src/**/*.slow.test.ts', 'src/**/*.live.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
          env: { PACKAGE_ROOT: resolve('packages', name) },
          provide: { timeoutScale },
          setupFiles: [resolve('vitest.setup.ts')],
        },
      })),
      {
        test: {
          name: 'acceptance',
          include: ['tooling/acceptance/*.test.ts'],
          exclude: [...configDefaults.exclude, '**/*.slow.test.ts', '**/*.acceptance.test.ts', '**/*.live.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
          provide: { timeoutScale },
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'evals',
          root: './packages/evals',
          include: ['src/**/*.test.ts', 'evals/**/*.test.ts', 'skills/**/*.test.ts'],
          exclude: [...configDefaults.exclude, '**/*.slow.test.ts', '**/*.live.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
          env: { PACKAGE_ROOT: resolve('packages', 'evals') },
          provide: { timeoutScale },
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'skills',
          include: ['skills/**/*.test.ts', 'evals/**/*.test.ts'],
          exclude: [...configDefaults.exclude, '**/*.slow.test.ts', '**/*.live.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'tooling',
          root: './scripts',
          include: ['*.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
        },
      },
      {
        test: {
          name: 'archgate',
          root: './.archgate',
          include: ['adrs/*.rules.test.ts'],
          testTimeout: Math.round(30_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
        },
      },
    ],
  },
});
