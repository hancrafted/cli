import { resolve } from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

const workspaces = ['kernel', 'host', 'slots', 'verify', 'markdown', 'cli'];

export default defineConfig({
  test: {
    coverage: { provider: 'v8' },
    projects: [
      ...workspaces.map((name) => ({
        test: {
          name,
          root: `./packages/${name}`,
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'src/**/*.slow.test.ts'],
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
