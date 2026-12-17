import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { declaredNames, lockedVersions } from './locked-specs.pure.ts';
import type { LockedState } from './locked-specs.types.ts';

function textAt(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const read = fs.read(join(cwd, path) as AbsolutePath);
  return read.kind === 'text' ? read.text : undefined;
}

export function lockedState(fs: Fs, cwd: AbsolutePath): LockedState {
  return {
    locked: lockedVersions(textAt(fs, cwd, 'package-lock.json')),
    declared: declaredNames(textAt(fs, cwd, 'package.json')),
  };
}
