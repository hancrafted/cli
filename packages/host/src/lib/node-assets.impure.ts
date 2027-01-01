import { readdirSync, readFileSync, type Dirent } from 'node:fs';
import { join } from 'node:path';

import type { AbsolutePath, Assets } from '@hancrafted/kernel';

import { idsUnder, staysInside, unknownAsset } from './assets.pure.ts';

function entriesOf(path: string): Dirent[] {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    return [];
  }
}

function filesUnder(root: string, directory: string): string[] {
  return entriesOf(join(root, directory))
    .filter((entry) => !entry.name.startsWith('.'))
    .flatMap((entry) => {
      const id = directory === '' ? entry.name : `${directory}/${entry.name}`;
      return entry.isDirectory() ? filesUnder(root, id) : [id];
    });
}

export function treeAssets(root: AbsolutePath): Assets {
  return {
    text(id) {
      if (!staysInside(id)) throw unknownAsset(id);
      try {
        return readFileSync(join(root, id), 'utf8');
      } catch {
        throw unknownAsset(id);
      }
    },
    list(prefix) {
      const directory = prefix.slice(0, Math.max(prefix.lastIndexOf('/'), 0));
      return idsUnder(filesUnder(root, directory), prefix);
    },
  } satisfies Assets;
}
