import type { ConfigKey } from '@hancrafted/kernel';

import { keyFault, noList, noneOf } from '../../../foundation/lib/config/key-faults.pure.ts';
import type { BlockKind } from '../../section.ts';
import type { BodyStructureFault } from './fault.types.ts';

const BLOCK_KINDS: Record<BlockKind, true> = { prose: true, 'ordered-list': true, 'unordered-list': true };

function isBlockKind(value: unknown): value is BlockKind {
  return typeof value === 'string' && Object.hasOwn(BLOCK_KINDS, value);
}

function invalidKindFaults(kinds: readonly unknown[], at: ConfigKey): readonly BodyStructureFault[] {
  return kinds.flatMap((kind, index) => (isBlockKind(kind) ? [] : [noneOf([...at, index], BLOCK_KINDS)]));
}

function repeatedKindFaults(kinds: readonly unknown[], at: ConfigKey): readonly BodyStructureFault[] {
  const seen = new Set<unknown>();
  return kinds.flatMap((kind, index) => {
    if (!isBlockKind(kind)) return [];
    const repeated = seen.has(kind);
    seen.add(kind);
    const wayOut = `"${kind}" is in the list already; remove one`;
    return repeated ? [keyFault('CONFIG_DUPLICATE_BLOCK_KIND', [...at, index], wayOut)] : [];
  });
}

export function mayHoldFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if (!('mayHold' in entry)) return [];
  const key = [...at, 'mayHold'];
  const written = entry.mayHold;
  if (!Array.isArray(written)) return [noList(key)];
  if (written.length === 0) {
    return [keyFault('CONFIG_EMPTY_CONSTRAINT', key, 'must name at least one kind; remove the key to allow all')];
  }
  return [...invalidKindFaults(written, key), ...repeatedKindFaults(written, key)];
}
