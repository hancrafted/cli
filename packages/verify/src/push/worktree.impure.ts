import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { runGit } from '../facts/git-facts.impure.ts';
import {
  DEPENDENCY_INPUTS,
  dependencyDrift,
  treeBlobs,
  workspacePath,
  worktreeName,
  worktreeOwner,
  type Blobs,
} from './push-target.pure.ts';

type WorktreePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

const folderOf = (ports: WorktreePorts): AbsolutePath =>
  join(ports.machine.stateDirectory, 'verify-worktrees') as AbsolutePath;

function removeTree(ports: WorktreePorts, path: AbsolutePath): void {
  ports.fs.remove(join(path, 'node_modules') as AbsolutePath);
  ports.fs.remove(path);
}

async function sweepAbandoned(ports: WorktreePorts, cwd: AbsolutePath): Promise<void> {
  const folder = folderOf(ports);
  for (const { name } of ports.fs.list(folder) ?? []) {
    const owner = worktreeOwner(name);
    if (owner !== undefined && !ports.proc.isAlive(owner)) removeTree(ports, join(folder, name) as AbsolutePath);
  }
  await runGit(ports, cwd, ['worktree', 'prune']);
}

export async function addWorktree(ports: WorktreePorts, cwd: AbsolutePath, commit: string): Promise<AbsolutePath> {
  await sweepAbandoned(ports, cwd);
  ports.fs.makeDirectory(folderOf(ports), false);
  const path = join(folderOf(ports), worktreeName(ports.proc.pid, commit)) as AbsolutePath;
  const run = await runGit(ports, cwd, ['worktree', 'add', '--detach', '--force', path, commit]);
  if (run.status !== 0) {
    removeTree(ports, path);
    throw new Error(`git worktree add for ${commit.slice(0, 12)} failed: ${run.stderr}`);
  }
  return path;
}

export async function removeWorktree(ports: WorktreePorts, cwd: AbsolutePath, path: AbsolutePath): Promise<void> {
  ports.fs.remove(join(path, 'node_modules') as AbsolutePath);
  await runGit(ports, cwd, ['worktree', 'remove', '--force', path]);
  removeTree(ports, path);
  await runGit(ports, cwd, ['worktree', 'prune']);
}

interface LinkScope {
  source: AbsolutePath;
  target: AbsolutePath;
  checkout: AbsolutePath;
  worktree: AbsolutePath;
  workspaces: string[];
}

function linkTarget(ports: WorktreePorts, from: AbsolutePath, scope: LinkScope): AbsolutePath {
  const inside = workspacePath(ports.fs.realPath(from) ?? from, scope.checkout);
  if (inside === undefined) return from;
  scope.workspaces.push(inside);
  return join(scope.worktree, inside) as AbsolutePath;
}

function linkFolder(ports: WorktreePorts, scope: LinkScope): void {
  ports.fs.makeDirectory(scope.target, false);
  for (const entry of ports.fs.list(scope.source) ?? []) {
    if (entry.name.startsWith('.') && entry.name !== '.bin') continue;
    const from = join(scope.source, entry.name) as AbsolutePath;
    const to = join(scope.target, entry.name) as AbsolutePath;
    if (entry.name.startsWith('@') && entry.kind === 'directory')
      linkFolder(ports, { ...scope, source: from, target: to });
    else ports.fs.link(linkTarget(ports, from, scope), to);
  }
}

export function linkDependencies(ports: WorktreePorts, checkout: AbsolutePath, worktree: AbsolutePath): void {
  const source = join(checkout, 'node_modules') as AbsolutePath;
  if (ports.fs.kindOf(source, true) !== 'directory') return;
  const real = ports.fs.realPath(checkout) ?? checkout;
  const scope = { source, target: join(worktree, 'node_modules') as AbsolutePath, checkout: real, worktree };
  const workspaces: string[] = [];
  linkFolder(ports, { ...scope, workspaces });
  for (const workspace of workspaces) {
    const nested = join(real, workspace, 'node_modules') as AbsolutePath;
    const into = join(worktree, workspace) as AbsolutePath;
    if (ports.fs.kindOf(nested, true) === 'directory' && ports.fs.kindOf(into, true) === 'directory')
      ports.fs.link(nested, join(into, 'node_modules') as AbsolutePath);
  }
}

async function committedBlobs(ports: WorktreePorts, cwd: AbsolutePath, commit: string): Promise<Blobs> {
  const run = await runGit(ports, cwd, ['ls-tree', commit, '--', ...DEPENDENCY_INPUTS]);
  if (run.status !== 0) throw new Error(`git ls-tree ${commit.slice(0, 12)} failed: ${run.stderr}`);
  return treeBlobs(run.stdout);
}

async function workingBlobs(ports: WorktreePorts, cwd: AbsolutePath): Promise<Blobs> {
  const names = DEPENDENCY_INPUTS.filter((name) => ports.fs.kindOf(join(cwd, name) as AbsolutePath, true) === 'file');
  if (names.length === 0) return {};
  const run = await runGit(ports, cwd, ['hash-object', '--', ...names]);
  if (run.status !== 0) throw new Error(`git hash-object failed: ${run.stderr}`);
  const hashes = run.stdout.split('\n');
  return Object.fromEntries(names.map((name, index) => [name, hashes[index] ?? '']));
}

export async function dependencyDriftOf(ports: WorktreePorts, cwd: AbsolutePath, commit: string): Promise<string[]> {
  return dependencyDrift(await committedBlobs(ports, cwd, commit), await workingBlobs(ports, cwd));
}
