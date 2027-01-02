import { posix } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { ProjectPlace } from './sync.types.ts';

export const ROOT_MARKERS = ['.git', '.archgate', 'hancrafted.config.yaml'] as const;

const isProjectRoot = (fs: Fs, folder: AbsolutePath): boolean =>
  ROOT_MARKERS.some((marker) => fs.kindOf(posix.join(folder, marker) as AbsolutePath, false) !== undefined);

function enclosing(fs: Fs, folder: AbsolutePath): AbsolutePath | undefined {
  if (isProjectRoot(fs, folder)) return folder;
  const parent = posix.dirname(folder) as AbsolutePath;
  return parent === folder ? undefined : enclosing(fs, parent);
}

export function placeOf(fs: Fs, cwd: AbsolutePath): ProjectPlace {
  if (isProjectRoot(fs, cwd)) return { kind: 'root' };
  const root = enclosing(fs, posix.dirname(cwd) as AbsolutePath);
  return root === undefined ? { kind: 'none' } : { kind: 'inside', root };
}
