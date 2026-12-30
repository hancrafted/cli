import { join } from 'node:path';
import { git, REPOSITORY, writeFiles } from '../../../acceptance/hancrafted.ts';
import { withTools } from '../../../acceptance/repository.ts';

const POOL = join(REPOSITORY, 'tooling/gate/acceptance/projects/pool/files');
const APPROVALS = 'scripts/acceptance-changes.json';
const originBranch = (name: string): string => `refs/remotes/origin/${name}`;

function commit(project: string, folder: string, ...paths: readonly string[]): string {
  const at = ['--git-dir', join(project, '.git'), '--work-tree', '.'];
  git(folder, ...at, 'add', '--all', ...(paths.length > 0 ? ['--', ...paths] : []));
  git(folder, ...at, 'commit', '--quiet', '--allow-empty', '--message', 'change');
  return git(project, 'rev-parse', 'HEAD');
}

function startFromMain(project: string): string {
  const start = commit(project, POOL);
  git(project, 'update-ref', originBranch('main'), start);
  return start;
}

function branchFromMain(project: string): void {
  startFromMain(project);
  commit(project, project);
}

const setups = {
  'the branch is committed': withTools(branchFromMain),
  'the change is not committed': withTools(startFromMain),
  'nobody fetched main': withTools((project) => {
    branchFromMain(project);
    git(project, 'update-ref', '-d', originBranch('main'));
  }),
  'main holds the approval already': withTools((project) => {
    commit(project, POOL);
    git(project, 'update-ref', originBranch('main'), commit(project, project, APPROVALS));
    commit(project, project);
  }),
  'main got another suite after the branch started': withTools((project) => {
    const start = startFromMain(project);
    writeFiles(project, { 'packages/later/acceptance/later.test.ts': "it('is later', () => {});\n" });
    git(project, 'update-ref', originBranch('main'), commit(project, project, 'packages/later'));
    git(project, 'reset', '--quiet', '--hard', start);
    commit(project, project);
  }),
  'the branch release holds the change': withTools((project) => {
    branchFromMain(project);
    git(project, 'update-ref', originBranch('release'), 'HEAD');
  }),
  'main holds no suite': withTools((project) => {
    git(project, 'update-ref', originBranch('main'), commit(project, project, '.gitignore'));
    commit(project, project);
  }),
};

export const support = { setups };
