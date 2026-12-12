import { invalidValue } from '../../../foundation/lib/config/selector-faults.pure.ts';
import type { BlockKind } from '../../section.ts';
import { fault } from './fault.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';

const BLOCK_KINDS: Record<BlockKind, true> = { prose: true, 'ordered-list': true, 'unordered-list': true };

function isBlockKind(value: unknown): value is BlockKind {
  return typeof value === 'string' && Object.hasOwn(BLOCK_KINDS, value);
}

function invalidKindFaults(kinds: readonly unknown[], at: string): readonly BodyStructureFault[] {
  return kinds.flatMap((kind, index) => (isBlockKind(kind) ? [] : [invalidValue(`${at}.mayHold[${index}]`)]));
}

function repeatedKindFaults(kinds: readonly unknown[], at: string): readonly BodyStructureFault[] {
  const seen = new Set<unknown>();
  return kinds.flatMap((kind, index) => {
    if (!isBlockKind(kind)) return [];
    const repeated = seen.has(kind);
    seen.add(kind);
    return repeated ? [fault('CONFIG_DUPLICATE_BLOCK_KIND', `${at}.mayHold[${index}]`)] : [];
  });
}

export function mayHoldFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  if (!('mayHold' in entry)) return [];
  const written = entry.mayHold;
  if (!Array.isArray(written)) return [invalidValue(`${at}.mayHold`)];
  if (written.length === 0) return [fault('CONFIG_EMPTY_CONSTRAINT', `${at}.mayHold`)];
  return [...invalidKindFaults(written, at), ...repeatedKindFaults(written, at)];
}
