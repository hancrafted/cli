export const MUTATION_RUNNER_CONFIG = 'vitest.mutation.config.ts';

export function mutationRunnerConfig(): string {
  return `import { defineConfig, mergeConfig } from 'vitest/config';

import base from './vitest.config.ts';
import { timeoutScale } from './vitest.timeout-scale.ts';

export default mergeConfig(base, defineConfig({ test: { testTimeout: Math.round(30_000 * timeoutScale) } }));
`;
}
