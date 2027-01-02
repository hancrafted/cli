import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { errorText } from '../lib/error-text.pure.ts';
import type { Changes, SinceBase } from '../plan/plan.types.ts';
import { NO_CHANGES, PLANS } from '../plan/plans.pure.ts';
import { baseBranchFrom, hiddenFromStatus, hookIndex, splitLines } from './git-facts.pure.ts';
import type { ChangeRequest, GitCommand } from './git-facts.types.ts';

type GitPorts = Pick<Ports, 'proc' | 'machine'>;

interface GitRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

const commandOf = (command: string[] | GitCommand): GitCommand =>
  Array.isArray(command) ? { args: command } : command;

export async function runGitUntrimmed(
  ports: GitPorts,
  cwd: AbsolutePath,
  command: string[] | GitCommand,
): Promise<GitRun> {
  const { args, variables, input } = commandOf(command);
  const environment = ports.machine.baseEnvironment(variables);
  const request = { command: 'git', args, cwd, environment, output: 'capture' as const };
  try {
    const run = await ports.proc.run(input === undefined ? request : { ...request, input });
    return { status: run.code, stdout: run.stdout, stderr: run.stderr.trim() };
  } catch (error) {
    return { status: null, stdout: '', stderr: errorText(error) };
  }
}

export async function runGit(ports: GitPorts, cwd: AbsolutePath, command: string[] | GitCommand): Promise<GitRun> {
  const run = await runGitUntrimmed(ports, cwd, command);
  return { ...run, stdout: run.stdout.trim() };
}

export async function mustGit(ports: GitPorts, cwd: AbsolutePath, command: string[] | GitCommand): Promise<GitRun> {
  const run = await runGit(ports, cwd, command);
  if (run.status !== 0) throw new Error(`git ${commandOf(command).args.join(' ')} failed: ${run.stderr}`);
  return run;
}

export async function gitCommonDir(ports: GitPorts, cwd: AbsolutePath): Promise<AbsolutePath | null> {
  const run = await runGit(ports, cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  return run.status === 0 ? (run.stdout as AbsolutePath) : null;
}

export async function folderInRepository(ports: GitPorts, cwd: AbsolutePath): Promise<string> {
  const run = await runGit(ports, cwd, ['rev-parse', '--show-prefix']);
  return run.status === 0 ? run.stdout.replace(/\/$/, '') : '';
}

export async function detectBaseBranch(ports: GitPorts, cwd: AbsolutePath): Promise<string> {
  const head = await runGit(ports, cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  const configured = await runGit(ports, cwd, ['config', 'init.defaultBranch']);
  return baseBranchFrom(
    head.status === 0 ? head.stdout : undefined,
    configured.status === 0 ? configured.stdout : undefined,
  );
}

async function baseRef(ports: GitPorts, cwd: AbsolutePath, baseBranch: string): Promise<string | null> {
  for (const ref of [`origin/${baseBranch}`, baseBranch]) {
    const run = await runGit(ports, cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
    if (run.status === 0) return ref;
  }
  return null;
}

export async function changesSinceBase(
  ports: GitPorts,
  cwd: AbsolutePath,
  { baseBranch, commit = 'HEAD' }: { baseBranch: string; commit?: string },
): Promise<SinceBase> {
  const ref = await baseRef(ports, cwd, baseBranch);
  if (ref === null) return { kind: 'sinceBase', mergeBase: null, paths: [], pushedRefs: [] };
  const base = await runGit(ports, cwd, ['merge-base', commit, ref]);
  if (base.status === 1) return { kind: 'sinceBase', mergeBase: null, paths: [], pushedRefs: [] };
  if (base.status !== 0) throw new Error(`git merge-base ${commit} ${ref} failed: ${base.stderr}`);
  const diff = await mustGit(ports, cwd, ['diff', '--name-only', '--no-renames', '--relative', base.stdout, commit]);
  return { kind: 'sinceBase', mergeBase: base.stdout, paths: splitLines(diff.stdout), pushedRefs: [] };
}

export async function workingTreeStatus(ports: GitPorts, cwd: AbsolutePath): Promise<string | undefined> {
  const run = await runGit(ports, cwd, ['status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none']);
  const tags = await runGit(ports, cwd, ['ls-files', '-v']);
  if (run.status !== 0 || tags.status !== 0) return undefined;
  return [run.stdout, ...hiddenFromStatus(tags.stdout)].filter((line) => line !== '').join('\n');
}

export async function headCommit(ports: GitPorts, cwd: AbsolutePath): Promise<string | undefined> {
  const run = await runGit(ports, cwd, ['rev-parse', 'HEAD']);
  return run.status === 0 && run.stdout !== '' ? run.stdout : undefined;
}

async function stagedPaths(ports: GitPorts, cwd: AbsolutePath): Promise<string[]> {
  const variables = hookIndex(ports.machine.variables);
  const run = await mustGit(ports, cwd, {
    args: ['diff', '--cached', '--name-only', '--no-renames', '--relative'],
    variables,
  });
  return splitLines(run.stdout);
}

export async function readChanges(ports: GitPorts, request: ChangeRequest): Promise<Changes> {
  const { name, cwd, baseBranch } = request;
  const kind = PLANS[name].changes;
  if (kind === 'staged') return { kind, paths: await stagedPaths(ports, cwd) };
  if (kind === 'sinceBase') return changesSinceBase(ports, cwd, { baseBranch });
  return NO_CHANGES;
}
