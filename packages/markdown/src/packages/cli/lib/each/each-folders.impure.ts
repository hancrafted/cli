import { readHostDirectory, resolvedKindOf } from '../../../foundation/lib/platform/node-host.impure.ts';
import { DEFAULT_CONFIG } from '../argv/usage.pure.ts';
import type { EachFolders } from './each.types.ts';

export function eachChildPath(folder: string, name: string): string {
  return `${folder.replace(/\/+$/, '')}/${name}`;
}

function byCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

export function listEachFolders(folder: string): EachFolders | undefined {
  const entries = readHostDirectory(folder);
  if (entries === undefined) return undefined;

  const children = entries
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('.'))
    .map((name) => eachChildPath(folder, name))
    .filter((child) => resolvedKindOf(child) === 'directory')
    .sort(byCodeUnit);
  const holdsConfig = (child: string) => resolvedKindOf(eachChildPath(child, DEFAULT_CONFIG)) === 'file';
  return { governed: children.filter(holdsConfig), ungoverned: children.filter((child) => !holdsConfig(child)) };
}
