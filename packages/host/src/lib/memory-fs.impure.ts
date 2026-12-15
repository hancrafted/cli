import type { Entry, MemoryTime } from './memory-fs.types.ts';
import { dirname, join } from 'node:path';
import type { AbsolutePath, EntryKind, EpochMilliseconds, Fs, FsRead } from '@hancrafted/kernel';
import type { MemorySeed } from './memory-ports.types.ts';

const FOLLOW_LIMIT = 8;

function parentsOf(path: string): string[] {
  const parts = path.split('/').filter((part) => part !== '');
  return parts.slice(0, -1).map((_, index) => `/${parts.slice(0, index + 1).join('/')}`);
}

export function place(entries: Map<string, Entry>, path: string, entry: Entry): void {
  for (const parent of parentsOf(path)) entries.set(parent, { kind: 'directory' });
  entries.set(path, entry);
}

export function seedEntries(seed: MemorySeed): Map<string, Entry> {
  const entries = new Map<string, Entry>([['/', { kind: 'directory' }]]);
  for (const directory of seed.directories ?? []) place(entries, directory, { kind: 'directory' });
  for (const [path, text] of Object.entries(seed.files ?? {})) place(entries, path, { kind: 'file', text });
  for (const [path, target] of Object.entries(seed.symlinks ?? {})) place(entries, path, { kind: 'symlink', target });
  return entries;
}

function targetOf(link: string, target: string): string {
  return target.startsWith('/') ? target : join(dirname(link), target);
}

function resolvePath(entries: Map<string, Entry>, path: string, hops = 0): string | undefined {
  const entry = entries.get(path);
  if (entry === undefined) return undefined;
  if (entry.kind !== 'symlink') return path;
  return hops >= FOLLOW_LIMIT ? undefined : resolvePath(entries, targetOf(path, entry.target), hops + 1);
}

function resolveEntry(entries: Map<string, Entry>, path: string): Entry | undefined {
  const resolved = resolvePath(entries, path);
  return resolved === undefined ? undefined : entries.get(resolved);
}

function listing(entries: Map<string, Entry>, directory: string): { name: string; kind: EntryKind }[] | undefined {
  const resolved = resolvePath(entries, directory);
  if (resolved === undefined || entries.get(resolved)?.kind !== 'directory') return undefined;
  const prefix = resolved === '/' ? '/' : `${resolved}/`;
  return [...entries]
    .filter(([path]) => path.startsWith(prefix) && path !== resolved && !path.slice(prefix.length).includes('/'))
    .map(([path, entry]) => ({ name: path.slice(prefix.length), kind: entry.kind }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function readText(entries: Map<string, Entry>, path: string): FsRead {
  const entry = resolveEntry(entries, path);
  if (entry === undefined) return { kind: 'missing' };
  return entry.kind === 'file' ? { kind: 'text', text: entry.text } : { kind: 'failed', code: 'EISDIR' };
}

function makeFolders(entries: Map<string, Entry>, path: string): void {
  for (const folder of [...parentsOf(path), path]) if (!entries.has(folder)) entries.set(folder, { kind: 'directory' });
}

const coded = (code: string, path: string): Error => Object.assign(new Error(`${code}: ${path}`), { code });

function requireParent(entries: Map<string, Entry>, path: string): void {
  if (!entries.has(parentsOf(path).at(-1) ?? '/')) throw coded('ENOENT', path);
}

function removeTree(entries: Map<string, Entry>, stamps: Map<string, EpochMilliseconds>, path: string): void {
  for (const key of [...entries.keys()]) {
    if (key !== path && !key.startsWith(`${path}/`)) continue;
    entries.delete(key);
    stamps.delete(key);
  }
}

function moveTree(entries: Map<string, Entry>, stamps: Map<string, EpochMilliseconds>) {
  return (from: string, to: string): void => {
    for (const key of [...entries.keys()]) {
      if (key !== from && !key.startsWith(`${from}/`)) continue;
      const target = `${to}${key.slice(from.length)}`;
      entries.set(target, entries.get(key) as Entry);
      entries.delete(key);
      const stamp = stamps.get(key);
      stamps.delete(key);
      if (stamp !== undefined) stamps.set(target, stamp);
    }
  };
}

function renameOperation(entries: Map<string, Entry>, stamps: Map<string, EpochMilliseconds>): Fs['rename'] {
  const move = moveTree(entries, stamps);
  return (from, to) => {
    if (!entries.has(from)) return 'missing';
    if (entries.has(to)) return 'exists';
    requireParent(entries, to);
    move(from, to);
    return 'renamed';
  };
}

function linkOperation(entries: Map<string, Entry>): Fs['link'] {
  return (target, path) => {
    requireParent(entries, path);
    if (entries.has(path)) throw coded('EEXIST', path);
    entries.set(path, { kind: 'symlink', target });
  };
}

function linkTarget(entries: Map<string, Entry>, path: string): string | undefined {
  const entry = entries.get(path);
  return entry?.kind === 'symlink' ? entry.target : undefined;
}

function readOperations(
  entries: Map<string, Entry>,
): Pick<Fs, 'read' | 'readBytes' | 'list' | 'kindOf' | 'realPath' | 'readLink'> {
  return {
    read: (path) => readText(entries, path),
    readBytes: (path) => {
      const read = readText(entries, path);
      return read.kind === 'text' ? new TextEncoder().encode(read.text) : undefined;
    },
    list: (directory) => listing(entries, directory),
    kindOf: (path, follow) => (follow ? resolveEntry(entries, path) : entries.get(path))?.kind,
    realPath: (path) => resolvePath(entries, path) as AbsolutePath | undefined,
    readLink: (path) => linkTarget(entries, path),
  };
}

function fileEntry(text: string, mode: number | undefined, before: Entry | undefined): Entry {
  const kept = mode ?? (before?.kind === 'file' ? before.mode : undefined);
  return kept === undefined ? { kind: 'file', text } : { kind: 'file', text, mode: kept };
}

function writeOperations(
  entries: Map<string, Entry>,
  time: MemoryTime,
): Omit<Fs, keyof ReturnType<typeof readOperations> | 'link'> {
  let temporaryCount = 0;
  const stamps = new Map<string, EpochMilliseconds>();
  return {
    modifiedAt: (path) => (entries.has(path) ? (stamps.get(path) ?? time.startedAt) : undefined),
    write(path, text, mode) {
      requireParent(entries, path);
      entries.set(path, fileEntry(text, mode, entries.get(path)));
      stamps.set(path, time.now());
    },
    makeDirectory(path, exclusive) {
      if (entries.has(path)) return 'exists';
      if (exclusive) requireParent(entries, path);
      makeFolders(entries, path);
      stamps.set(path, time.now());
      return 'made';
    },
    makeTemporaryDirectory(prefix) {
      temporaryCount += 1;
      const path = `/tmp/${prefix}${temporaryCount}` as AbsolutePath;
      makeFolders(entries, path);
      return path;
    },
    remove: (path) => removeTree(entries, stamps, path),
    rename: renameOperation(entries, stamps),
  };
}

export function memoryFs(entries: Map<string, Entry>, time: MemoryTime): Fs {
  return { ...readOperations(entries), ...writeOperations(entries, time), link: linkOperation(entries) };
}
