import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const workspaces = ['kernel', 'host', 'markdown', 'cli'];

export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage: { provider: 'v8' },
    projects: [
      ...workspaces.map((name) => ({
        test: {
          name,
          root: `./packages/${name}`,
          include: ['src/**/*.test.ts'],
          // Suites that spawn the source entry as a child process run slower under a parallel run.
          testTimeout: 30_000,
          env: { PACKAGE_ROOT: resolve('packages', name) },
          setupFiles: [resolve('vitest.setup.ts')],
        },
      })),
      { test: { name: 'archgate', root: './.archgate', include: ['adrs/*.rules.test.ts'] } },
    ],
  },
});
