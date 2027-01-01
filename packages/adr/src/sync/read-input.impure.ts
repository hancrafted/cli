import { posix } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { InputRead, Unreadable } from './sync.types.ts';

const LINK_TO_NOTHING = 'it is a link to nothing';
const NOT_LISTED = 'its files cannot be listed';

export const absolute = (cwd: AbsolutePath, relative: string): AbsolutePath =>
  posix.join(cwd, relative) as AbsolutePath;

export function readInput(fs: Fs, cwd: AbsolutePath, path: string): InputRead {
  const read = fs.read(absolute(cwd, path));
  if (read.kind === 'failed') return { kind: 'unreadable', input: { path, reason: read.code } };
  if (read.kind === 'text') return read;
  const isLink = fs.kindOf(absolute(cwd, path), false) === 'symlink';
  return isLink ? { kind: 'unreadable', input: { path, reason: LINK_TO_NOTHING } } : read;
}

export function unlistedFolder(fs: Fs, cwd: AbsolutePath, path: string): Unreadable[] {
  const folder = absolute(cwd, path);
  const isThere = fs.kindOf(folder, false) !== undefined;
  return isThere && fs.list(folder) === undefined ? [{ path, reason: NOT_LISTED }] : [];
}
