import type { Integration } from '../plan/plan.types.ts';
import {
  vitestBuildConfig,
  vitestConfig,
  vitestSetup,
  vitestSlowConfig,
  vitestTimeoutScale,
} from './vitest-template.pure.ts';

export const vitest: Integration = {
  id: 'vitest',
  label: 'vitest — testing',

  plan() {
    return [
      { kind: 'installDeps', dev: ['vitest', '@vitest/coverage-v8', 'vite'] },
      { kind: 'writeFile', path: 'vitest.setup.ts', contents: vitestSetup(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.timeout-scale.ts', contents: vitestTimeoutScale(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.config.ts', contents: vitestConfig(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.slow.config.ts', contents: vitestSlowConfig(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.build.config.ts', contents: vitestBuildConfig(), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { test: 'vitest run', 'test:watch': 'vitest watch' } } },
      { kind: 'appendLines', path: '.gitignore', lines: ['coverage/'] },
    ];
  },
};
