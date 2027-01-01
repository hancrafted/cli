import { join } from 'node:path';
import { git, REPOSITORY } from '../../../acceptance/hancrafted.ts';
import { withTools } from '../../../acceptance/repository.ts';

const MAIN = join(REPOSITORY, 'tooling/gate/acceptance/projects/own-path/files');

function commit(project: string, folder: string): string {
  const at = ['--git-dir', join(project, '.git'), '--work-tree', '.'];
  git(folder, ...at, 'add', '--all');
  git(folder, ...at, 'commit', '--quiet', '--message', 'change');
  return git(project, 'rev-parse', 'HEAD');
}

const setups = {
  'the branch is committed': withTools((project) => {
    git(project, 'update-ref', 'refs/remotes/origin/main', commit(project, MAIN));
    commit(project, project);
  }),
};

export const support = { setups };
