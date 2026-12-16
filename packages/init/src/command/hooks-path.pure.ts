import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const HUSKY_HOOKS_PATH = '.husky/_';

export function hooksPathConflicts(answers: Answers, hooksPath: string | undefined): string[] {
  if (!has({ answers }, 'husky') || hooksPath === undefined || hooksPath === HUSKY_HOOKS_PATH) return [];
  return [
    'conflict hooks core.hooksPath',
    `    core.hooksPath is ${hooksPath}; husky sets it to ${HUSKY_HOOKS_PATH}, and git would stop running the hooks in ${hooksPath}`,
    '    move those hooks into .husky/ and run `git config --unset core.hooksPath` where it is set, or leave husky out with --integrations',
  ];
}
