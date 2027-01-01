import { posix } from 'node:path';

import type { Hash } from '@hancrafted/kernel';

import type { Catalog } from '../catalog/catalog.types.ts';
import type { DeletionOf } from './deletion.types.ts';
import { ARCHGATE_FOLDER } from './desire.pure.ts';
import type { Observed } from './sync.types.ts';

const RULE_MOVED = 'its rule is now in .archgate/oxlint-plugin/';
const NOT_SELECTED = 'a pack ADR the selected packs do not ship';

export function deletionsIn({ manifest, adrs }: Catalog, { texts }: Observed, hash: Hash): DeletionOf {
  const digest = (text: string): string => hash.sha256(text.replaceAll('\r\n', '\n'));
  const shipped = new Map<string, readonly string[]>(
    adrs.flatMap(({ files }) => files.map(({ path, text }) => [`${ARCHGATE_FOLDER}/${path}`, [digest(text)]] as const)),
  );
  return (path) => {
    const moved = manifest.retiredRules[posix.basename(path)];
    const known = moved ?? shipped.get(path);
    return {
      reason: moved === undefined ? NOT_SELECTED : RULE_MOVED,
      isEdited: known !== undefined && !known.includes(digest(texts[path] ?? '')),
    };
  };
}
