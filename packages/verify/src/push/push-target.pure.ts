import { isAbsolute, relative, sep } from 'node:path';
import { splitLines } from '../facts/git-facts.pure.ts';

export type Where = 'checkout' | 'worktree';

export interface PushedCommit {
  commit: string;
  refs: string[];
  where: Where;
}

export type PushTarget =
  | { kind: 'working-tree' }
  | { kind: 'deletions-only' }
  | { kind: 'commits'; commits: PushedCommit[] };

export interface CheckoutState {
  head: string | undefined;
  clean: boolean;
}

const NO_COMMIT = /^0+$/;

function pushLines(stdin: string): { commit: string; ref: string }[] {
  return splitLines(stdin)
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields.length >= 4)
    .map(([, commit = '', ref = '']) => ({ commit, ref }));
}

export function pushTargetOf(stdin: string, checkout: CheckoutState): PushTarget {
  const lines = pushLines(stdin);
  if (lines.length === 0) return { kind: 'working-tree' };
  const grouped = new Map<string, string[]>();
  for (const { commit, ref } of lines.filter((line) => !NO_COMMIT.test(line.commit)))
    grouped.set(commit, [...(grouped.get(commit) ?? []), ref]);
  if (grouped.size === 0) return { kind: 'deletions-only' };
  const commits = [...grouped].map(([commit, refs]): PushedCommit => {
    const where = commit === checkout.head && checkout.clean ? 'checkout' : 'worktree';
    return { commit, refs, where };
  });
  return { kind: 'commits', commits };
}

const LOCKFILES: readonly string[] = [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
];

export const DEPENDENCY_INPUTS: readonly string[] = ['package.json', ...LOCKFILES];

export type Blobs = Readonly<Record<string, string>>;

export function dependencyDrift(committed: Blobs, working: Blobs): string[] {
  const lockfiles = LOCKFILES.filter((name) => committed[name] !== undefined || working[name] !== undefined);
  const compared = lockfiles.length > 0 ? lockfiles : ['package.json'];
  return compared.filter((name) => committed[name] !== working[name]);
}

export function treeBlobs(lsTree: string): Blobs {
  const pairs = splitLines(lsTree).map((line) => {
    const [meta = '', name = ''] = line.split('\t');
    return [name, meta.split(' ')[2] ?? ''] as const;
  });
  return Object.fromEntries(pairs.filter(([name, blob]) => name !== '' && blob !== ''));
}

const WORKTREE_NAME = /^(\d+)-[0-9a-f]+$/;

export function worktreeName(pid: number, commit: string): string {
  return `${pid}-${commit.slice(0, 12)}`;
}

export function worktreeOwner(name: string): number | undefined {
  const match = WORKTREE_NAME.exec(name);
  return match === null ? undefined : Number(match[1]);
}

export function workspacePath(real: string, checkout: string): string | undefined {
  const inside = relative(checkout, real);
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) return undefined;
  return inside.split(sep)[0] === 'node_modules' ? undefined : inside;
}
