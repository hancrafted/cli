import type { Action, Integration } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { FALLOW_VERSION } from './fallow.pure.ts';
import { VITE_DEPENDENCY } from './vitest.pure.ts';

const TYPE_AWARE_PACKAGE = 'fallow-type-aware';

const RUNNER_CONFIG = `import { defineConfig, mergeConfig } from 'vitest/config';

import base from './vitest.config.ts';
import { timeoutScale } from './vitest.timeout-scale.ts';

export default mergeConfig(base, defineConfig({ test: { testTimeout: Math.round(30_000 * timeoutScale) } }));
`;

export const mutation: Integration = {
  id: 'mutation',
  label: 'mutation — mutation testing (advisory at pre-push, hard gate nightly)',

  plan(input) {
    const runnerConfig: Action[] = has(input, 'vitest')
      ? [{ kind: 'writeFile', path: 'vitest.mutation.config.ts', contents: RUNNER_CONFIG, overwrite: true }]
      : [];
    return [
      {
        kind: 'installDeps',
        dev: [`fallow@${FALLOW_VERSION}`, `${TYPE_AWARE_PACKAGE}@${FALLOW_VERSION}`, VITE_DEPENDENCY],
      },
      ...runnerConfig,
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { 'test:mutation': verifyCommand('mutation') } } },
    ];
  },
};
