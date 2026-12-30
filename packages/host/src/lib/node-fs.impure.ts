import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
  type Stats,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import type { AbsolutePath, EntryKind, EpochMilliseconds, Fs } from '@hancrafted/kernel';
import { forgetFolder, trackFolder } from './end-on-signal.impure.ts';
import { linkTypeOf } from './link-type.pure.ts';

function fileMode(path: string): number | undefined {
  try {
    const stats = statSync(path, { throwIfNoEntry: false });
    return stats?.isFile() === true ? stats.mode & 0o7777 : undefined;
  } catch {
    return undefined;
  }
}

function kindOfStats(stats: Pick<Stats, 'isFile' | 'isDirectory' | 'isSymbolicLink'>): EntryKind {
  if (stats.isSymbolicLink()) return 'symlink';
  if (stats.isDirectory()) return 'directory';
  return stats.isFile() ? 'file' : 'other';
}

type Symlink = (target: string, path: string, type: 'file' | 'junction') => void;

export function linkThrough(symlink: Symlink): Fs['link'] {
  return (target, path) => {
    const resolved = isAbsolute(target) ? target : join(dirname(path), target);
    const targetIsDirectory = statSync(resolved, { throwIfNoEntry: false })?.isDirectory() === true;
    symlink(target, path, linkTypeOf(targetIsDirectory));
  };
}

function errorCode(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : 'UNKNOWN';
}

const onlySourceCanBeMissing = (from: string, to: string): boolean => dirname(from) === dirname(to);

const sourceWasMissing = (from: string, to: string): boolean =>
  onlySourceCanBeMissing(from, to) || lstatSync(from, { throwIfNoEntry: false }) === undefined;

type Rename = (from: string, to: string) => void;

export function renameThrough(rename: Rename): Fs['rename'] {
  return (from, to) => {
    if (lstatSync(to, { throwIfNoEntry: false }) !== undefined) return 'exists';
    try {
      rename(from, to);
      return 'renamed';
    } catch (error) {
      const code = errorCode(error);
      if (code === 'ENOTEMPTY' || code === 'EEXIST') return 'exists';
      if (code === 'ENOENT' && sourceWasMissing(from, to)) return 'missing';
      throw error;
    }
  };
}

function realPathOf(path: AbsolutePath): AbsolutePath | undefined {
  try {
    return realpathSync(path) as AbsolutePath;
  } catch {
    return undefined;
  }
}

export const nodeFs = {
  read(path) {
    try {
      return { kind: 'text', text: readFileSync(path, 'utf8') };
    } catch (error) {
      const code = errorCode(error);
      return code === 'ENOENT' ? { kind: 'missing' } : { kind: 'failed', code };
    }
  },
  readBytes(path) {
    try {
      return new Uint8Array(readFileSync(path));
    } catch {
      return undefined;
    }
  },
  list(directory) {
    try {
      return readdirSync(directory, { withFileTypes: true })
        .map((entry) => ({ name: entry.name, kind: kindOfStats(entry) }))
        .sort((left, right) => left.name.localeCompare(right.name));
    } catch {
      return undefined;
    }
  },
  kindOf(path, follow) {
    try {
      const stats = (follow ? statSync : lstatSync)(path, { throwIfNoEntry: false });
      return stats === undefined ? undefined : kindOfStats(stats);
    } catch {
      return undefined;
    }
  },
  realPath: realPathOf,
  readLink(path) {
    try {
      return readlinkSync(path);
    } catch {
      return undefined;
    }
  },
  link: linkThrough(symlinkSync),
  modifiedAt(path) {
    try {
      const stats = statSync(path, { throwIfNoEntry: false });
      return stats === undefined ? undefined : (stats.mtimeMs as EpochMilliseconds);
    } catch {
      return undefined;
    }
  },
  write(path, text, mode?: number) {
    const staging = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    const kept = mode === undefined ? fileMode(path) : undefined;
    try {
      writeFileSync(staging, text, mode === undefined ? undefined : { mode });
      if (kept !== undefined) chmodSync(staging, kept);
      renameSync(staging, path);
    } catch (error) {
      rmSync(staging, { force: true });
      throw error;
    }
  },
  makeDirectory(path, exclusive) {
    try {
      const made = mkdirSync(path, { recursive: !exclusive });
      return exclusive || made !== undefined ? 'made' : 'exists';
    } catch (error) {
      if (errorCode(error) === 'EEXIST') return 'exists';
      throw error;
    }
  },
  makeTemporaryDirectory(prefix) {
    const made = mkdtempSync(join(tmpdir(), prefix));
    trackFolder(realpathSync(made));
    return made as AbsolutePath;
  },
  remove(path) {
    const folder = realPathOf(path);
    rmSync(path, { recursive: true, force: true });
    if (folder !== undefined) forgetFolder(folder);
  },
  rename: renameThrough(renameSync),
} satisfies Fs;
