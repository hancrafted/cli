import { isAbsolute, relative, sep } from 'node:path';

import { splitLines } from '../facts/git-facts.pure.ts';
import { isRecord, parseJson } from '../lib/json.pure.ts';
import type { PushLine, PushedCommit, Blobs, WorktreeOwner, OwnerNow } from './snapshot.types.ts';

const NO_OBJECT = /^0+$/;

export function pushLines(stdin: string): PushLine[] {
  return splitLines(stdin)
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields.length >= 4)
    .map(([, local = '', remoteRef = '']) => ({ local, remoteRef }));
}

export const sendsObject = (line: PushLine): boolean => !NO_OBJECT.test(line.local);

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

export const shortObject = (object: string): string => object.slice(0, 12);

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

export const isStagingFile = (name: string): boolean => name.endsWith('.tmp');

export function worktreeName(pid: number, object: string): string {
  return `${pid}-${shortObject(object)}`;
}

export function encodeOwner(owner: WorktreeOwner): string {
  return `${JSON.stringify(owner)}\n`;
}

const stringOrUndefined = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export function parseOwner(text: string): WorktreeOwner | undefined {
  const parsed = parseJson(text);
  if (!isRecord(parsed)) return undefined;
  const { pid, start, startUtc } = parsed;
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return undefined;
  return { pid, start: stringOrUndefined(start), startUtc: stringOrUndefined(startUtc) };
}

export function ownerGone(recorded: WorktreeOwner | undefined, now: OwnerNow): boolean {
  if (recorded === undefined || !now.alive) return true;
  const bothProbed = recorded.startUtc !== undefined && now.startUtc !== undefined;
  return bothProbed && recorded.startUtc !== now.startUtc;
}

export function workspacePath(real: string, checkout: string): string | undefined {
  const inside = relative(checkout, real);
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) return undefined;
  return inside.split(sep).includes('node_modules') ? undefined : inside;
}
