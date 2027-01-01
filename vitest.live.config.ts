import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    passWithNoTests: false,
    globalSetup: [resolve('vitest.live.setup.ts')],
    projects: [
      {
        test: {
          name: 'acceptance',
          include: ['packages/*/acceptance/**/*.live.test.ts', 'tooling/*/acceptance/**/*.live.test.ts'],
          testTimeout: 300_000,
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'host',
          root: './packages/host',
          include: ['src/**/*.live.test.ts'],
          testTimeout: 300_000,
          env: { PACKAGE_ROOT: resolve('packages', 'host') },
          setupFiles: [resolve('vitest.setup.ts')],
        },
      },
      {
        test: {
          name: 'evals',
          root: './packages/evals',
          include: ['evals/**/*.live.test.ts', 'skills/**/*.live.test.ts'],
          testTimeout: 300_000,
          env: { PACKAGE_ROOT: resolve('packages', 'evals') },
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
      {
        test: {
          name: 'skills',
          include: ['evals/**/*.live.test.ts', 'skills/**/*.live.test.ts'],
          testTimeout: 300_000,
          setupFiles: [resolve('vitest.setup.ts'), resolve('packages/evals/evals/harness/strip-git-env.setup.ts')],
        },
      },
    ],
  },
});
