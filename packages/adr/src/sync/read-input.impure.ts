import { posix } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { InputRead, Unreadable } from './sync.types.ts';

const LINK_TO_NOTHING = 'it is a link to nothing';
const NOT_LISTED = 'its files cannot be listed';
const NOT_OPENED = 'its files cannot be opened';

export const absolute = (cwd: AbsolutePath, relative: string): AbsolutePath =>
  posix.join(cwd, relative) as AbsolutePath;

export function readInput(fs: Fs, cwd: AbsolutePath, path: string): InputRead {
  const read = fs.read(absolute(cwd, path));
  if (read.kind === 'failed') return { kind: 'unreadable', input: { path, reason: read.code } };
  if (read.kind === 'text') return read;
  const isLink = fs.kindOf(absolute(cwd, path), false) === 'symlink';
  return isLink ? { kind: 'unreadable', input: { path, reason: LINK_TO_NOTHING } } : read;
}

function folderProblem(fs: Fs, folder: AbsolutePath): string | undefined {
  if (fs.kindOf(folder, false) === undefined) return undefined;
  const entries = fs.list(folder);
  if (entries === undefined) return NOT_LISTED;
  return entries.some(({ name }) => fs.kindOf(absolute(folder, name), false) === undefined) ? NOT_OPENED : undefined;
}

export function unreadableFolders(fs: Fs, cwd: AbsolutePath, path: string): Unreadable[] {
  return [posix.dirname(path), path].flatMap((folder) => {
    const reason = folderProblem(fs, absolute(cwd, folder));
    return reason === undefined ? [] : [{ path: folder, reason }];
  });
}
