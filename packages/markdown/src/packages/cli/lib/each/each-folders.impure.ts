import { readHostDirectory, resolvedKindOf } from '../../../foundation/lib/platform/node-host.impure.ts';
import type { MarkdownConfigs } from '../run/config-reading.types.ts';
import type { EachFolders } from './each.types.ts';

function eachChildPath(folder: string, name: string): string {
  return `${folder.replace(/\/+$/, '')}/${name}`;
}

function byCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

export function listEachFolders(folder: string, fileIn: MarkdownConfigs['fileIn']): EachFolders | undefined {
  const entries = readHostDirectory(folder);
  if (entries === undefined) return undefined;

  const children = entries
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('.'))
    .map((name) => eachChildPath(folder, name))
    .filter((child) => resolvedKindOf(child) === 'directory')
    .sort(byCodeUnit);
  const files = new Map(children.map((child) => [child, fileIn(child)]));
  return {
    governed: [...files].flatMap(([root, file]) =>
      file === undefined ? [] : [{ root, config: eachChildPath(root, file) }],
    ),
    ungoverned: children.filter((child) => files.get(child) === undefined),
  };
}
