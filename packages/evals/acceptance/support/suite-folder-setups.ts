import { mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Support, type Setup } from '../../../../tooling/acceptance/cases.ts';
import { git, temporaryFolder } from '../../../../tooling/acceptance/hancrafted.ts';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';
import { observe, STORE, SUITE } from './results.ts';
import { ALL_COMMITTED, support as shared } from './setups.ts';

const OTHER_SUITE = 'suites/greeter';

const committedInTheOtherFolder: Setup = (project) => {
  const variables = shared.setups[ALL_COMMITTED](project);
  mkdirSync(join(project, dirname(OTHER_SUITE)), { recursive: true });
  renameSync(join(project, SUITE), join(project, OTHER_SUITE));
  git(project, 'add', '--all', OTHER_SUITE, SUITE);
  git(project, 'commit', '--quiet', '--message', 'move the suite');
  return variables;
};

function observeTheOtherFolder(project: string): Tree {
  const view = temporaryFolder();
  for (const [path, target] of [
    [SUITE, OTHER_SUITE],
    [STORE, STORE],
  ]) {
    mkdirSync(dirname(join(view, path)), { recursive: true });
    symlinkSync(join(project, target), join(view, path));
  }
  return observe(view);
}

export const suiteFolderSupport: Support = {
  ...shared,
  setups: { ...shared.setups, 'the suite is suites/greeter, all is committed': committedInTheOtherFolder },
  observe: (project) => ({ ...observe(project), ...observeTheOtherFolder(project) }),
};
