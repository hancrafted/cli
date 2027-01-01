import { join } from 'node:path';

import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { runGit } from '../facts/git-facts.impure.ts';
import { errorText } from '../lib/error-text.pure.ts';
import {
  encodeOwner,
  isStagingFile,
  OWNER_SUFFIX,
  ownerGone,
  parseOwner,
  shortObject,
  workspacePath,
  worktreeName,
} from './snapshot.pure.ts';
import type { SnapshotTree, WorktreeOwner } from './snapshot.types.ts';
import type { WorktreeScope } from './worktree.types.ts';

type WorktreePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

const folderOf = (ports: WorktreePorts): AbsolutePath =>
  join(ports.machine.stateDirectory, 'verify-worktrees') as AbsolutePath;

const ownerFileOf = (path: AbsolutePath): AbsolutePath => `${path}${OWNER_SUFFIX}` as AbsolutePath;

function recordedOwner(ports: WorktreePorts, path: AbsolutePath): WorktreeOwner | undefined {
  const read = ports.fs.read(ownerFileOf(path));
  return read.kind === 'text' ? parseOwner(read.text) : undefined;
}

function abandoned(ports: WorktreePorts, path: AbsolutePath): boolean {
  const owner = recordedOwner(ports, path);
  if (owner === undefined) return true;
  return ownerGone(owner, { alive: ports.proc.isAlive(owner.pid), startUtc: ports.proc.startTime(owner.pid, 'UTC') });
}

function removeOrWarn({ ports, warn }: WorktreeScope, path: AbsolutePath): void {
  try {
    ports.fs.remove(path);
  } catch (error) {
    warn(`could not remove ${path} (${errorText(error)}); remove it by hand`);
  }
}

async function sweepAbandoned(scope: WorktreeScope): Promise<void> {
  const { ports, cwd } = scope;
  const folder = folderOf(ports);
  const names = (ports.fs.list(folder) ?? [])
    .filter(({ name }) => !isStagingFile(name))
    .map(({ name }) => (name.endsWith(OWNER_SUFFIX) ? name.slice(0, -OWNER_SUFFIX.length) : name));
  for (const name of new Set(names)) {
    const path = join(folder, name) as AbsolutePath;
    if (!abandoned(ports, path)) continue;
    removeOrWarn(scope, path);
    removeOrWarn(scope, ownerFileOf(path));
  }
  await runGit(ports, cwd, ['worktree', 'prune']);
}

export async function removeWorktree(scope: WorktreeScope, path: AbsolutePath): Promise<void> {
  removeOrWarn(scope, path);
  removeOrWarn(scope, ownerFileOf(path));
  await runGit(scope.ports, scope.cwd, ['worktree', 'prune']);
}

export async function addWorktree(scope: WorktreeScope, snapshot: SnapshotTree): Promise<AbsolutePath> {
  const { ports, cwd } = scope;
  await sweepAbandoned(scope);
  ports.fs.makeDirectory(folderOf(ports), false);
  const path = join(folderOf(ports), worktreeName(ports.proc.pid, snapshot.tree)) as AbsolutePath;
  const { pid } = ports.proc;
  const owner = { pid, start: ports.proc.startTime(pid), startUtc: ports.proc.startTime(pid, 'UTC') };
  ports.fs.write(ownerFileOf(path), encodeOwner(owner));
  const steps: [AbsolutePath, string[]][] = [
    [cwd, ['worktree', 'add', '--detach', '--no-checkout', '--force', path, snapshot.base]],
    [path, ['read-tree', '--reset', '-u', snapshot.tree]],
  ];
  for (const [where, args] of steps) {
    const run = await runGit(ports, where, args);
    if (run.status === 0) continue;
    await removeWorktree(scope, path);
    throw new Error(`git ${args[0]} for ${shortObject(snapshot.tree)} failed: ${run.stderr}`);
  }
  return path;
}

interface Linking {
  ports: WorktreePorts;
  checkout: AbsolutePath;
  worktree: AbsolutePath;
  workspaces: Set<string>;
}

const INSTALL_LOCK = '.package-lock.json';

const linksAsPackage = (name: string): boolean => !name.startsWith('.') || name === INSTALL_LOCK;

function linkTarget(linking: Linking, from: AbsolutePath): { target: AbsolutePath; workspace?: string } | undefined {
  const real = linking.ports.fs.realPath(from);
  if (real === undefined) return undefined;
  const inside = workspacePath(real, linking.checkout);
  if (inside === undefined) return { target: real };
  return { target: join(linking.worktree, inside) as AbsolutePath, workspace: inside };
}

function linkBins(linking: Linking, source: AbsolutePath, target: AbsolutePath): void {
  linking.ports.fs.makeDirectory(target, false);
  for (const entry of linking.ports.fs.list(source) ?? []) {
    const link = linkTarget(linking, join(source, entry.name) as AbsolutePath);
    if (link !== undefined) linking.ports.fs.link(link.target, join(target, entry.name) as AbsolutePath);
  }
}

function linkPackage(linking: Linking, from: AbsolutePath, to: AbsolutePath): void {
  const link = linkTarget(linking, from);
  if (link === undefined) return;
  if (link.workspace !== undefined) linking.workspaces.add(link.workspace);
  linking.ports.fs.link(link.target, to);
}

function linkModules(linking: Linking, source: AbsolutePath, target: AbsolutePath): void {
  linking.ports.fs.makeDirectory(target, false);
  for (const entry of linking.ports.fs.list(source) ?? []) {
    const from = join(source, entry.name) as AbsolutePath;
    const to = join(target, entry.name) as AbsolutePath;
    if (entry.name === '.bin') linkBins(linking, from, to);
    else if (entry.name.startsWith('@') && entry.kind === 'directory') linkModules(linking, from, to);
    else if (linksAsPackage(entry.name)) linkPackage(linking, from, to);
  }
}

export function linkDependencies(ports: WorktreePorts, checkout: AbsolutePath, worktree: AbsolutePath): void {
  const real = ports.fs.realPath(checkout) ?? checkout;
  const linking: Linking = { ports, checkout: real, worktree, workspaces: new Set(['']) };
  for (const workspace of linking.workspaces) {
    const source = join(real, workspace, 'node_modules') as AbsolutePath;
    const into = join(worktree, workspace) as AbsolutePath;
    if (ports.fs.kindOf(source, true) !== 'directory' || ports.fs.kindOf(into, true) !== 'directory') continue;
    linkModules(linking, source, join(into, 'node_modules') as AbsolutePath);
  }
}
