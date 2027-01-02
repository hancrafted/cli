import { readHostDirectory, resolvedKindOf } from '../../../foundation/lib/platform/node-host.impure.ts';

function eachChildPath(folder: string, name: string): string {
  return `${folder.replace(/\/+$/, '')}/${name}`;
}

function byCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

export function listEachFolders(folder: string): readonly string[] | undefined {
  return readHostDirectory(folder)
    ?.map((entry) => entry.name)
    .filter((name) => !name.startsWith('.'))
    .map((name) => eachChildPath(folder, name))
    .filter((child) => resolvedKindOf(child) === 'directory')
    .sort(byCodeUnit);
}
