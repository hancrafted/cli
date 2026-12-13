import { configDefaults, defineConfig } from 'vitest/config';

if (process.env.EVALS_LIVE !== '1') {
  throw new Error(
    'npm run test:live calls real CLIs and services and spends subscription runs; set EVALS_LIVE=1 to opt in',
  );
}

export default defineConfig({
  test: {
    passWithNoTests: false,
    include: ['**/*.live.test.ts'],
    exclude: [...configDefaults.exclude, '.worktrees/**', '.references/**', '.agents/**', '.claude/**'],
    setupFiles: ['evals/harness/strip-git-env.setup.ts'],
    testTimeout: 300_000,
  },
});
