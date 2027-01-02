import { posix } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { ConfigText } from './adr-settings.types.ts';
import { absolute } from './read-input.impure.ts';
import type { Change } from './sync.types.ts';

export function assertUnchanged(fs: Fs, { file, path, text }: ConfigText): void {
  const now = fs.read(path);
  if ((now.kind === 'text' ? now.text : undefined) === text) return;
  throw new Error(`${file} changed after this command read it. Nothing was changed; run the command again.`);
}

export function writeText(fs: Fs, path: AbsolutePath, text: string): void {
  fs.makeDirectory(posix.dirname(path) as AbsolutePath, false);
  fs.write(path, text);
}

function relink(fs: Fs, path: AbsolutePath, target: string): void {
  fs.remove(path);
  fs.makeDirectory(posix.dirname(path) as AbsolutePath, false);
  fs.link(target, path);
}

export function applyChange(fs: Fs, cwd: AbsolutePath, change: Change): void {
  const path = absolute(cwd, change.path);
  switch (change.kind) {
    case 'write':
    case 'config':
      return writeText(fs, path, change.text);
    case 'delete':
    case 'unlink':
      return fs.remove(path);
    case 'link':
      return relink(fs, path, change.target);
  }
}
