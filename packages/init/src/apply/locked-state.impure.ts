import { dirname, join, relative, sep } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { declaredNames, lockedVersions, workspacesCover } from './locked-specs.pure.ts';
import type { LockedState } from './locked-specs.types.ts';

const LOCK_FILE = 'package-lock.json';

const PACKAGE_FILE = 'package.json';

interface LockHome {
  readonly folder: string;
  readonly memberPath: string;
}

function textAt(fs: Fs, folder: string, file: string): string | undefined {
  const read = fs.read(join(folder, file) as AbsolutePath);
  return read.kind === 'text' ? read.text : undefined;
}

function lockHome(fs: Fs, cwd: AbsolutePath): LockHome {
  for (let folder = dirname(cwd); ; folder = dirname(folder)) {
    const memberPath = relative(folder, cwd).split(sep).join('/');
    if (workspacesCover(textAt(fs, folder, PACKAGE_FILE), memberPath)) return { folder, memberPath };
    if (dirname(folder) === folder) return { folder: cwd, memberPath: '' };
  }
}

export function lockedState(fs: Fs, cwd: AbsolutePath): LockedState {
  const { folder, memberPath } = lockHome(fs, cwd);
  return {
    locked: lockedVersions(textAt(fs, folder, LOCK_FILE), memberPath),
    declared: declaredNames(textAt(fs, cwd, PACKAGE_FILE)),
  };
}
