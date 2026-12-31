import { configDefaults, defineConfig } from 'vitest/config';

import { timeoutScale } from './vitest.timeout-scale.ts';

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.build.test.ts'],
    exclude: [...configDefaults.exclude, '.agents/**', '.claude/**', '.worktrees/**'],
    testTimeout: Math.round(30_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),
  },
});
