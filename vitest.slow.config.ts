import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { timeoutScaleFrom } from './scripts/timeout-scale.ts';

const workspaces = ['kernel', 'host', 'slots', 'verify', 'markdown', 'adr', 'init', 'cli'];
const timeoutScale = timeoutScaleFrom(process.env.HANCRAFTED_TIMEOUT_SCALE);

export default defineConfig({
  test: {
    projects: workspaces.map((name) => ({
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
  },
});
