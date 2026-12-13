import type { SnapshotRange } from './snapshot-git.types.ts';
import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { headCommit, mustGit, runGit } from '../facts/git-facts.impure.ts';
import { hookIndex, splitLines } from '../facts/git-facts.pure.ts';
import { DEPENDENCY_INPUTS, dependencyDrift, treeBlobs } from './snapshot.pure.ts';
import type { Blobs } from './snapshot.types.ts';

type SnapshotPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

const SNAPSHOT_IDENTITY = ['-c', 'user.name=hancrafted verify', '-c', 'user.email=verify@hancrafted.invalid'];

export async function peelCommit(ports: SnapshotPorts, cwd: AbsolutePath, object: string): Promise<string | undefined> {
  const run = await runGit(ports, cwd, ['rev-parse', '--verify', '--quiet', `${object}^{commit}`]);
  return run.status === 0 && run.stdout !== '' ? run.stdout : undefined;
}

export async function indexTree(ports: SnapshotPorts, cwd: AbsolutePath): Promise<string> {
  const variables = hookIndex(ports.machine.variables);
  return (await mustGit(ports, cwd, { args: ['write-tree'], variables })).stdout;
}

export async function snapshotBase(ports: SnapshotPorts, cwd: AbsolutePath): Promise<string> {
  const head = await headCommit(ports, cwd);
  if (head !== undefined) return head;
  const empty = (await mustGit(ports, cwd, { args: ['mktree'], input: '' })).stdout;
  const message = 'hancrafted verify: the empty tree under a first commit';
  return (await mustGit(ports, cwd, [...SNAPSHOT_IDENTITY, 'commit-tree', empty, '-m', message])).stdout;
}

export async function pathsBetween(ports: SnapshotPorts, cwd: AbsolutePath, range: SnapshotRange): Promise<string[]> {
  return splitLines((await mustGit(ports, cwd, ['diff', '--name-only', range.base, range.tree])).stdout);
}

async function snapshotBlobs(ports: SnapshotPorts, cwd: AbsolutePath, tree: string): Promise<Blobs> {
  return treeBlobs((await mustGit(ports, cwd, ['ls-tree', tree, '--', ...DEPENDENCY_INPUTS])).stdout);
}

async function checkoutBlobs(ports: SnapshotPorts, cwd: AbsolutePath): Promise<Blobs> {
  const names = DEPENDENCY_INPUTS.filter((name) => ports.fs.kindOf(join(cwd, name) as AbsolutePath, true) === 'file');
  if (names.length === 0) return {};
  const hashes = splitLines((await mustGit(ports, cwd, ['hash-object', '--', ...names])).stdout);
  return Object.fromEntries(names.map((name, index) => [name, hashes[index] ?? '']));
}

export async function dependencyDriftOf(ports: SnapshotPorts, cwd: AbsolutePath, tree: string): Promise<string[]> {
  return dependencyDrift(await snapshotBlobs(ports, cwd, tree), await checkoutBlobs(ports, cwd));
}
