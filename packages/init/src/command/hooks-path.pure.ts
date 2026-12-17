import type { HooksPath } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const HUSKY_HOOKS_PATH = '.husky/_';

const huskyOwns = ({ target }: HooksPath): boolean => target.kind === 'husky';

function localConflict({ value, target }: HooksPath): string[] {
  if (target.kind === 'husky8') {
    return [
      'conflict hooks core.hooksPath',
      `    core.hooksPath is ${value}, where husky 8 runs its hooks; init sets up husky 9, which runs them from ${HUSKY_HOOKS_PATH}`,
      '    upgrade husky to 9, then run init again',
    ];
  }
  if (target.kind === 'rootHusky') {
    return [
      'conflict hooks core.hooksPath',
      `    core.hooksPath is ${value} in this repository, the husky folder of its root; your hooks run from ${target.hooks}, and init in ${target.folder} would write hooks git never runs`,
      '    leave husky out with --integrations',
    ];
  }
  return [
    'conflict hooks core.hooksPath',
    `    core.hooksPath is ${value} in this repository; husky sets it to ${HUSKY_HOOKS_PATH}, and git would stop running the hooks in ${value}`,
    '    move those hooks into .husky/ and run `git config --local --unset core.hooksPath`, or leave husky out with --integrations',
  ];
}

export function hooksPathConflicts(answers: Answers, hooksPath: HooksPath | undefined): string[] {
  if (!has({ answers }, 'husky') || hooksPath?.scope !== 'local' || huskyOwns(hooksPath)) return [];
  return localConflict(hooksPath);
}

export function hooksPathNotes(answers: Answers, hooksPath: HooksPath | undefined): string[] {
  if (!has({ answers }, 'husky') || hooksPath?.scope !== 'inherited' || huskyOwns(hooksPath)) return [];
  const { value } = hooksPath;
  return [
    `note: core.hooksPath is ${value} in your global or system git config; once husky sets ${HUSKY_HOOKS_PATH} in this repository, git will not run the hooks in ${value} here`,
  ];
}
