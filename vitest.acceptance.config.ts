import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

import { shardFrom } from './scripts/ci-shard.ts';
import { timeoutScaleFrom } from './scripts/timeout-scale.ts';

const timeoutScale = timeoutScaleFrom(process.env.HANCRAFTED_TIMEOUT_SCALE);
const binary = process.env.ACCEPTANCE_ALSO_RUN_BINARY;
if (binary !== undefined && process.env.ACCEPTANCE_BINARY !== undefined)
  throw new Error('Set either ACCEPTANCE_ALSO_RUN_BINARY or ACCEPTANCE_BINARY, not both');
for (const name of ['EVALS_LIVE', 'HANCRAFTED_LIVE']) delete process.env[name];
const shard = shardFrom(process.env);
delete process.env.CI_SHARD;

const sourceTests = {
  name: 'source',
  include: ['packages/*/acceptance/*.acceptance.test.ts', 'tooling/*/acceptance/*.acceptance.test.ts'],
};
const binaryTests = {
  name: 'binary',
  include: ['packages/{adr,cli,evals,init,markdown}/acceptance/*.acceptance.test.ts'],
  env: { ACCEPTANCE_BINARY: binary },
};

export default defineConfig({
  test: {
    ...shard,
    projects: (binary === undefined ? [sourceTests] : [sourceTests, binaryTests]).map((test) => ({
      extends: true as const,
      test,
    })),
    taskTitleValueFormatTruncate: 0,
    env: { TERM: 'dumb' },
    testTimeout: Math.round(120_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),
    setupFiles: [
      resolve('vitest.setup.ts'),
      resolve('packages/evals/evals/harness/strip-git-env.setup.ts'),
      resolve('tooling/acceptance/crashed-gap-tests.setup.ts'),
    ],
  },
});
