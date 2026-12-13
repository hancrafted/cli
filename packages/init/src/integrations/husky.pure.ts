import type { Action, HuskyHook, Integration } from '../plan/plan.types.ts';
import { hookBlocks, lintStagedConfig } from './husky-template.pure.ts';

export const DEFAULT_HOOKS: HuskyHook[] = ['pre-commit', 'pre-push'];

export const husky: Integration = {
  id: 'husky',
  label: 'husky — git hooks + commit verification',

  plan(ctx) {
    const hooks = ctx.answers.husky?.hooks ?? DEFAULT_HOOKS;
    const actions: Action[] = [
      { kind: 'installDeps', dev: ['husky', 'lint-staged'] },
      { kind: 'mergePackageJson', patch: { scripts: { prepare: 'husky' } } },
      { kind: 'writeFile', path: '.lintstagedrc.json', contents: lintStagedConfig(ctx.selected), overwrite: true },
    ];
    for (const hook of hooks) {
      for (const block of hookBlocks(hook, ctx.selected)) {
        actions.push({ kind: 'managedBlock', path: `.husky/${hook}`, comment: 'hash', ...block });
      }
    }
    actions.push({ kind: 'runCommand', command: 'npx', args: ['husky'] });
    return actions;
  },
};
