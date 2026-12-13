import { posix } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { absolute } from './observe.impure.ts';
import type { Change } from './sync.types.ts';

function put(fs: Fs, path: AbsolutePath, text: string): void {
  fs.makeDirectory(posix.dirname(path) as AbsolutePath, false);
  fs.write(path, text);
}

function relink(fs: Fs, path: AbsolutePath, target: string): void {
  if (fs.kindOf(path, false) === 'symlink') fs.remove(path);
  fs.makeDirectory(posix.dirname(path) as AbsolutePath, false);
  fs.link(target, path);
}

export function applyChange(fs: Fs, cwd: AbsolutePath, change: Change): void {
  const path = absolute(cwd, change.path);
  switch (change.kind) {
    case 'write':
    case 'config':
      return put(fs, path, change.text);
    case 'delete':
    case 'unlink':
      return fs.remove(path);
    case 'link':
      return relink(fs, path, change.target);
  }
}
