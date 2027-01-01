import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { ApplyContext } from './session.types.ts';

export const at = (session: ApplyContext, relative: string): AbsolutePath =>
  join(session.cwd, relative) as AbsolutePath;

export function readText(fs: Fs, path: AbsolutePath): string | undefined {
  const read = fs.read(path);
  if (read.kind === 'failed') throw new Error(`cannot read ${path}: ${read.code}`);
  return read.kind === 'text' ? read.text : undefined;
}

export const exists = (fs: Fs, path: AbsolutePath): boolean => fs.kindOf(path, false) !== undefined;

export const fileMode = (path: string): number => (path.startsWith('.husky/') ? 0o755 : 0o644);

export function ensureFolderOf(fs: Fs, path: AbsolutePath): void {
  fs.makeDirectory(join(path, '..') as AbsolutePath, false);
}
