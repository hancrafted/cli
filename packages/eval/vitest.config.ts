import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    passWithNoTests: true,
    setupFiles: ['evals/harness/strip-git-env.setup.ts'],
    include: ['**/*.{test,spec}.ts'],
    exclude: [
      ...configDefaults.exclude,
      '**/*.slow.test.ts',
      '**/*.live.test.ts',
      '.worktrees/**',
      '.references/**',
      '.agents/**',
      '.claude/**',
    ],
    coverage: {
      provider: 'v8',
    },
  },
});
