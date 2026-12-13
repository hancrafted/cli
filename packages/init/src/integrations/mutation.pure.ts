import type { Action, Integration } from '../plan/plan.types.ts';
import { mutationCommand } from '../plan/verify-command.pure.ts';
import { FALLOW_VERSION } from './fallow-template.pure.ts';
import { MUTATION_RUNNER_CONFIG, mutationRunnerConfig } from './mutation-template.pure.ts';

const TYPE_AWARE_PACKAGE = 'fallow-type-aware';

export const mutation: Integration = {
  id: 'mutation',
  label: 'mutation — mutation testing (advisory at pre-push, hard gate nightly)',

  plan(ctx) {
    const runnerConfig: Action[] = ctx.selected.includes('vitest')
      ? [{ kind: 'writeFile', path: MUTATION_RUNNER_CONFIG, contents: mutationRunnerConfig(), overwrite: true }]
      : [];
    return [
      { kind: 'installDeps', dev: [`fallow@${FALLOW_VERSION}`, `${TYPE_AWARE_PACKAGE}@${FALLOW_VERSION}`, 'vite'] },
      ...runnerConfig,
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { 'test:mutation': mutationCommand() } } },
    ];
  },
};
