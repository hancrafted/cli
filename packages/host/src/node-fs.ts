import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, type Stats } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AbsolutePath, EntryKind, Fs } from '@hancrafted/kernel';

function kindOfStats(stats: Pick<Stats, 'isFile' | 'isDirectory' | 'isSymbolicLink'>): EntryKind {
  if (stats.isSymbolicLink()) return 'symlink';
  if (stats.isDirectory()) return 'directory';
  return stats.isFile() ? 'file' : 'other';
}

function errorCode(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : 'UNKNOWN';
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
    return mkdtempSync(join(tmpdir(), prefix)) as AbsolutePath;
  },
  remove(path) {
    rmSync(path, { recursive: true, force: true });
  },
} satisfies Fs;
