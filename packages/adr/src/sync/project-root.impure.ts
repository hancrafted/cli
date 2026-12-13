import { posix } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

const ROOT_MARKERS = ['.git', '.archgate', 'harness.config.json'];

const isProjectRoot = (fs: Fs, folder: AbsolutePath): boolean =>
  ROOT_MARKERS.some((marker) => fs.kindOf(posix.join(folder, marker) as AbsolutePath, false) !== undefined);

function enclosing(fs: Fs, folder: AbsolutePath): AbsolutePath | undefined {
  if (isProjectRoot(fs, folder)) return folder;
  const parent = posix.dirname(folder) as AbsolutePath;
  return parent === folder ? undefined : enclosing(fs, parent);
}

export function enclosingRoot(fs: Fs, cwd: AbsolutePath): AbsolutePath | undefined {
  return isProjectRoot(fs, cwd) ? undefined : enclosing(fs, posix.dirname(cwd) as AbsolutePath);
}
