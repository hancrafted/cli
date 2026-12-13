import type { AbsolutePath, EntryKind, Fs, FsRead } from '@hancrafted/kernel';
import type { MemorySeed } from './memory-ports.ts';

export type Entry = { kind: 'file'; text: string } | { kind: 'directory' } | { kind: 'symlink'; target: string };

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

function resolveEntry(entries: Map<string, Entry>, path: string, hops = 0): Entry | undefined {
  const entry = entries.get(path);
  if (entry?.kind !== 'symlink') return entry;
  return hops >= FOLLOW_LIMIT ? undefined : resolveEntry(entries, entry.target, hops + 1);
}

function listing(entries: Map<string, Entry>, directory: string): { name: string; kind: EntryKind }[] | undefined {
  if (resolveEntry(entries, directory)?.kind !== 'directory') return undefined;
  const prefix = directory === '/' ? '/' : `${directory}/`;
  return [...entries]
    .filter(([path]) => path.startsWith(prefix) && path !== directory && !path.slice(prefix.length).includes('/'))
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

export function memoryFs(entries: Map<string, Entry>): Fs {
  let temporaryCount = 0;
  return {
    read: (path) => readText(entries, path),
    list: (directory) => listing(entries, directory),
    kindOf: (path, follow) => (follow ? resolveEntry(entries, path) : entries.get(path))?.kind,
    makeDirectory(path, exclusive) {
      if (entries.has(path)) return 'exists';
      if (exclusive && !entries.has(parentsOf(path).at(-1) ?? '/')) throw new Error(`ENOENT: ${path}`);
      makeFolders(entries, path);
      return 'made';
    },
    makeTemporaryDirectory(prefix) {
      temporaryCount += 1;
      const path = `/tmp/${prefix}${temporaryCount}` as AbsolutePath;
      makeFolders(entries, path);
      return path;
    },
    remove(path) {
      for (const key of [...entries.keys()]) if (key === path || key.startsWith(`${path}/`)) entries.delete(key);
    },
  };
}
