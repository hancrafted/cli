import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { shardFrom } from './scripts/ci-shard.ts';
import { timeoutScaleFrom } from './scripts/timeout-scale.ts';

const timeoutScale = timeoutScaleFrom(process.env.HANCRAFTED_TIMEOUT_SCALE);
for (const name of ['EVALS_LIVE', 'HANCRAFTED_LIVE']) delete process.env[name];
const shard = shardFrom(process.env);
delete process.env.CI_SHARD;

export default defineConfig({
  test: {
    ...shard,
    include: ['packages/*/acceptance/*.acceptance.test.ts', 'tooling/*/acceptance/*.acceptance.test.ts'],
    testTimeout: Math.round(120_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),
    setupFiles: [resolve('vitest.setup.ts'), resolve('packages/eval/evals/harness/strip-git-env.setup.ts')],
  },
});
