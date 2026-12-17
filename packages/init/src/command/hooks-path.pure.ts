import { relative } from 'node:path';
import type { HooksPath } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const HUSKY_HOOKS_PATH = '.husky/_';

const HUSKY_8_HOOKS_PATH = '.husky';

const inProject = ({ realPath, realProjectRoot }: HooksPath): string => relative(realProjectRoot, realPath);

const huskyOwns = (hooksPath: HooksPath): boolean => inProject(hooksPath) === HUSKY_HOOKS_PATH;

function localConflict(hooksPath: HooksPath): string[] {
  const { value } = hooksPath;
  if (inProject(hooksPath) === HUSKY_8_HOOKS_PATH) {
    return [
      'conflict hooks core.hooksPath',
      `    core.hooksPath is ${value}, where husky 8 runs its hooks; init sets up husky 9, which runs them from ${HUSKY_HOOKS_PATH}`,
      '    upgrade husky to 9, then run init again',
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
