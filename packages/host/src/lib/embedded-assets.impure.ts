import { readFileSync } from 'node:fs';

import type { Assets } from '@hancrafted/kernel';

import { idsUnder, unknownAsset } from './assets.pure.ts';

export function embeddedAssets(table: Readonly<Record<string, string>>): Assets {
  return {
    text(id) {
      if (!Object.hasOwn(table, id)) throw unknownAsset(id);
      return readFileSync(table[id], 'utf8');
    },
    list: (prefix) => idsUnder(Object.keys(table), prefix),
  } satisfies Assets;
}
