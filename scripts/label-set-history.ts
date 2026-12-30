import { execFileSync } from 'node:child_process';
import { GIT_ISOLATION } from './adopter-eval-environment.ts';
import { parseLog, type History, type IssueExport, type LoggedCommit, type Repo } from './label-set.ts';

interface Clone {
  readonly repo: Repo;
  readonly folder: string;
  readonly revision: string;
  readonly issues: readonly IssueExport[];
}

function git(folder: string, ...args: string[]): string {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(kept), ...GIT_ISOLATION };
  return execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, env });
}

const LOG = [
  '--no-merges',
  '-z',
  '--numstat',
  '--find-renames=50%',
  '--diff-algorithm=myers',
  '--format=%x1e%H%x1f%B%x1f',
];

function skillsAt(folder: string, { sha, files }: LoggedCommit): readonly string[] {
  if (!files.some((file) => file.path.startsWith('evals/'))) return [];
  const listed = git(folder, 'ls-tree', '-d', '-z', '--name-only', sha, 'skills/');
  return listed
    .split('\0')
    .filter((path) => path !== '')
    .map((path) => path.slice('skills/'.length));
}

export function historyOf({ repo, folder, revision, issues }: Clone): History {
  const logged = parseLog(git(folder, 'log', revision, ...LOG));
  return { repo, issues, commits: logged.map((commit) => ({ ...commit, skills: skillsAt(folder, commit) })) };
}
