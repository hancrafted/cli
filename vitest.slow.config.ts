import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

import { timeoutScaleFrom } from './scripts/timeout-scale.ts';

const workspaces = ['kernel', 'host', 'config', 'slots', 'verify', 'markdown', 'adr', 'init', 'cli'];
const timeoutScale = timeoutScaleFrom(process.env.HANCRAFTED_TIMEOUT_SCALE);
for (const name of ['EVALS_LIVE', 'HANCRAFTED_LIVE']) delete process.env[name];

export default defineConfig({
  test: {
    projects: [
      ...workspaces.map((name) => ({
        test: {
          name,
          root: `./packages/${name}`,
          include: ['src/**/*.slow.test.ts'],
          testTimeout: Math.round(120_000 * timeoutScale),
          hookTimeout: Math.round(10_000 * timeoutScale),
          env: { PACKAGE_ROOT: resolve('packages', name) },
          provide: { timeoutScale },
          setupFiles: [resolve('vitest.setup.ts')],
        },
      })),
      {
        test: {
          name: 'evals',
          root: './packages/evals',
          include: ['evals/**/*.slow.test.ts', 'skills/**/*.slow.test.ts'],
          testTimeout: Math.round(60_000 * timeoutScale),
          hookTimeout: Math.round(60_000 * timeoutScale),
          env: { PACKAGE_ROOT: resolve('packages', 'evals') },
          provide: { timeoutScale },
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'skills',
          include: ['skills/**/*.slow.test.ts', 'evals/**/*.slow.test.ts', 'skills/**/*.slow.test.ts'],
          testTimeout: Math.round(60_000 * timeoutScale),
          hookTimeout: Math.round(60_000 * timeoutScale),
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
    ],
  },
});
