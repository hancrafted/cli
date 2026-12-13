import { isAbsolute, relative, sep } from 'node:path';
import { splitLines } from '../facts/git-facts.pure.ts';

export interface PushLine {
  local: string;
  remoteRef: string;
}

const NO_OBJECT = /^0+$/;

export function pushLines(stdin: string): PushLine[] {
  return splitLines(stdin)
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields.length >= 4)
    .map(([, local = '', remoteRef = '']) => ({ local, remoteRef }));
}

export const sendsObject = (line: PushLine): boolean => !NO_OBJECT.test(line.local);

export interface PushedCommit {
  commit: string;
  refs: string[];
}

export function groupByCommit(peeled: readonly { commit: string; ref: string }[]): PushedCommit[] {
  const grouped = new Map<string, string[]>();
  for (const { commit, ref } of peeled) grouped.set(commit, [...(grouped.get(commit) ?? []), ref]);
  return [...grouped].map(([commit, refs]) => ({ commit, refs }));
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

export function dependencyDrift(snapshot: Blobs, checkout: Blobs): string[] {
  const lockfiles = LOCKFILES.filter((name) => snapshot[name] !== undefined || checkout[name] !== undefined);
  const compared = lockfiles.length > 0 ? lockfiles : ['package.json'];
  return compared.filter((name) => snapshot[name] !== checkout[name]);
}

export function treeBlobs(lsTree: string): Blobs {
  const pairs = splitLines(lsTree).map((line) => {
    const [meta = '', name = ''] = line.split('\t');
    return [name, meta.split(' ')[2] ?? ''] as const;
  });
  return Object.fromEntries(pairs.filter(([name, blob]) => name !== '' && blob !== ''));
}

export const OWNER_SUFFIX = '.owner.json';

export function worktreeName(pid: number, object: string): string {
  return `${pid}-${object.slice(0, 12)}`;
}

export interface WorktreeOwner {
  pid: number;
  start: string | undefined;
}

export function encodeOwner(owner: WorktreeOwner): string {
  return `${JSON.stringify(owner)}\n`;
}

export function parseOwner(text: string): WorktreeOwner | undefined {
  try {
    const { pid, start } = JSON.parse(text) as { pid?: unknown; start?: unknown };
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return undefined;
    return { pid, start: typeof start === 'string' ? start : undefined };
  } catch {
    return undefined;
  }
}

export interface OwnerNow {
  alive: boolean;
  start: string | undefined;
}

export function ownerGone(recorded: WorktreeOwner | undefined, now: OwnerNow): boolean {
  return recorded === undefined || !now.alive || recorded.start !== now.start;
}

export function workspacePath(real: string, checkout: string): string | undefined {
  const inside = relative(checkout, real);
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) return undefined;
  return inside.split(sep).includes('node_modules') ? undefined : inside;
}
