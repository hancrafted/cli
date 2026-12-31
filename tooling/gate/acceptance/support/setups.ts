import { chmodSync, existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { git, REPOSITORY, type Variables, writeFiles } from '../../../acceptance/hancrafted.ts';
import type { Tree } from '../../../acceptance/layers.ts';
import { readText, withTools } from '../../../acceptance/repository.ts';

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

const COMMANDS = '.git/commands';
const SHOWS_SCRIPTS = '.git/shows-scripts';
const SCRIPT_CALL = /\bnpm run -s ([\w:-]+)/g;

function addStandIns(project: string): Variables {
  mkdirSync(join(project, 'node_modules'));
  mkdirSync(join(project, 'packages'));
  symlinkSync(join(REPOSITORY, 'packages/cli'), join(project, 'packages/cli'));
  symlinkSync(process.execPath, join(project, 'commands/node'));
  git(project, 'config', 'core.hooksPath', '.husky');
  git(project, 'add', '--all');
  return { PATH: [join(project, 'commands'), '/usr/bin', '/bin'].join(delimiter), npm_config_update_notifier: 'false' };
}

function scriptsBelow(text: string, scripts: Readonly<Record<string, string>>): string[] {
  const names = new Set<string>();
  const visit = (line: string): void => {
    for (const [, name] of line.matchAll(SCRIPT_CALL)) {
      if (names.has(name)) continue;
      names.add(name);
      visit(scripts[name]);
    }
  };
  visit(text);
  return [...names].toSorted();
}

function observe(project: string): Tree {
  if (!existsSync(join(project, COMMANDS))) return {};
  const commands = readText(project, COMMANDS).split('\n').filter(Boolean).toSorted().join('\n');
  if (!existsSync(join(project, SHOWS_SCRIPTS))) return { 'commands.txt': `${commands}\n` };
  const { scripts } = JSON.parse(readText(project, 'package.json')) as { scripts: Record<string, string> };
  const texts = scriptsBelow(commands, scripts).map((name) => `npm run ${name}\n  ${scripts[name]}`);
  return { 'commands.txt': `${commands}\n\n${texts.join('\n')}\n` };
}

const setups = {
  'every tool writes down how it is called': addStandIns,
  'every tool writes down how it is called, and what each npm script runs': (project: string) => {
    writeFiles(project, { [SHOWS_SCRIPTS]: '' });
    return addStandIns(project);
  },
  'a file of an approved case is executable': withTools((project) => {
    startFromMain(project);
    chmodSync(join(project, 'packages/pool/acceptance/cases/failure/full/input/state.json'), 0o755);
    commit(project, project);
  }),
  'the branch started from the integration branch': withTools((project) => {
    git(project, 'update-ref', originBranch('main'), commit(project, project, '.gitignore'));
    git(project, 'update-ref', originBranch('epic/vision-refactor'), commit(project, POOL));
    commit(project, project);
  }),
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

export const support = { setups, observe };
