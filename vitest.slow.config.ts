import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const workspaces = ['kernel', 'host', 'slots', 'verify', 'markdown', 'cli'];

export default defineConfig({
  test: {
    projects: workspaces.map((name) => ({
      test: {
        name,
        root: `./packages/${name}`,
        include: ['src/**/*.slow.test.ts'],
        testTimeout: 120_000,
        env: { PACKAGE_ROOT: resolve('packages', name) },
        setupFiles: [resolve('vitest.setup.ts')],
      },
    })),
  },
});
