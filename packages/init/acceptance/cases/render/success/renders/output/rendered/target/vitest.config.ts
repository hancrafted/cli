import { configDefaults, defineConfig } from 'vitest/config';

import { timeoutScale } from './vitest.timeout-scale.ts';

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.{test,spec}.ts'],
    exclude: [
      ...configDefaults.exclude,
      '.agents/**',
      '.claude/**',
      '.worktrees/**',
      '**/*.slow.test.ts',
      '**/*.build.test.ts',
      '**/*.live.test.ts',
    ],
    testTimeout: Math.round(5_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),
    coverage: {
      provider: 'v8',
    },
  },
});
