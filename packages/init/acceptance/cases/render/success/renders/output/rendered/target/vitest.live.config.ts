import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./vitest.live.setup.ts'],
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.live.test.ts'],
    exclude: [...configDefaults.exclude, '.agents/**', '.claude/**', '.worktrees/**'],
    testTimeout: 300_000,
    hookTimeout: 60_000,
  },
});
