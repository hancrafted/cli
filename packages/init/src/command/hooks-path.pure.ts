import type { Facts, HooksPath, HuskyRun, RootHuskyDeclaration } from '../detect/facts.types.ts';
import { huskyFolder, UNSAFE_FOLDER_CHARACTERS } from '../integrations/husky.pure.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const huskyOwns = ({ target }: HooksPath): boolean => target.kind === 'husky';

function localConflict({ value, target }: HooksPath, folder: string): string[] {
  const huskyHooks = `${huskyFolder(folder)}/_`;
  if (target.kind === 'husky8') {
    return [
      'conflict hooks core.hooksPath',
      `    core.hooksPath is ${value}, where husky 8 runs its hooks; init sets up husky 9, which runs them from ${huskyHooks}`,
      '    upgrade husky to 9, then run init again',
    ];
  }
  if (target.kind === 'rootHusky') {
    return [
      'conflict hooks core.hooksPath',
      `    core.hooksPath is ${value} in this repository, the husky folder of its root; your hooks run from ${target.hooks}, and husky in ${target.folder} would point git at ${huskyHooks} and stop them`,
      '    leave husky out with --integrations',
    ];
  }
  return [
    'conflict hooks core.hooksPath',
    `    core.hooksPath is ${value} in this repository; husky sets it to ${huskyHooks}, and git would stop running the hooks in ${value}`,
    `    move those hooks into ${huskyFolder(folder)}/ and run \`git config --local --unset core.hooksPath\`, or leave husky out with --integrations`,
  ];
}

function rootPointsGit(run: HuskyRun | undefined): string {
  if (run === undefined) {
    return 'once husky runs at the root it points core.hooksPath at .husky/_ under husky 9 or .husky under husky 8';
  }
  if (run.install) {
    return `once npm install runs husky install at the root it points core.hooksPath at ${run.target} under husky 8 or .husky/_ under husky 9`;
  }
  return `once npm install runs husky at the root it points core.hooksPath at ${run.target}/_`;
}

function declaredRootConflict({ huskyFolder: hasHuskyFolder, run }: RootHuskyDeclaration, folder: string): string[] {
  const own = huskyFolder(folder);
  const declares = [
    hasHuskyFolder ? 'the folder .husky' : undefined,
    run === undefined ? undefined : `the prepare script ${JSON.stringify(run.prepare)}`,
  ]
    .filter((part) => part !== undefined)
    .join(' and ');
  return [
    'conflict hooks core.hooksPath',
    `    the root of this repository declares husky with ${declares}; git runs the hooks of one husky folder per repository, so ${rootPointsGit(run)} and stops the hooks in ${own}, and npm install in ${folder} points it back at ${own}/_ and stops the root's`,
    '    leave husky out with --integrations',
  ];
}

export function hooksPathConflicts(
  answers: Answers,
  { hooksPath, rootHusky, gitFolder }: Pick<Facts, 'hooksPath' | 'rootHusky' | 'gitFolder'>,
): string[] {
  if (!has({ answers }, 'husky')) return [];
  if (hooksPath?.scope === 'local' && !huskyOwns(hooksPath)) return localConflict(hooksPath, gitFolder);
  return rootHusky === undefined ? [] : declaredRootConflict(rootHusky, gitFolder);
}

export function hooksPathNotes(answers: Answers, hooksPath: HooksPath | undefined, folder: string): string[] {
  if (!has({ answers }, 'husky') || hooksPath?.scope !== 'inherited' || huskyOwns(hooksPath)) return [];
  const { value } = hooksPath;
  return [
    `note: core.hooksPath is ${value} in your global or system git config; once husky sets ${huskyFolder(folder)}/_ in this repository, git will not run the hooks in ${value} here`,
  ];
}

export function huskyFolderConflicts(answers: Answers, folder: string): string[] {
  if (!has({ answers }, 'husky') || !UNSAFE_FOLDER_CHARACTERS.test(folder)) return [];
  return [
    'conflict hooks folder',
    `    init in ${folder} writes the path ${huskyFolder(folder)} into the prepare script and the hooks, and the shell would change a folder name with a quote, $, backtick or backslash`,
    '    rename the folder, or leave husky out with --integrations',
  ];
}
