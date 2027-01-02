import type { ConfigKey } from '@hancrafted/kernel';

import { invalidValue, keyFault, noneOf, seenAt } from '../../../foundation/lib/config/key-faults.pure.ts';
import type { HeadingEntry, HeadingPresence, HeadingPurpose } from '../../section.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { isAnchoredLiteral, isPattern } from './pattern-dialect.pure.ts';

const PRESENCE: Record<HeadingPresence, true> = { required: true, optional: true };

const COUNT_FLOORS = { minCount: 0, maxCount: 1 } as const;

function isCount(value: unknown, floor: number): value is number {
  return Number.isInteger(value) && (value as number) >= floor;
}

const FORBIDDEN_KEYS: Record<HeadingPurpose, readonly (keyof HeadingEntry)[]> = {
  heading: ['minCount', 'maxCount'],
  enumeration: ['presence'],
};

function forbiddenKeyFaults(
  entry: Record<string, unknown>,
  purpose: HeadingPurpose,
  at: ConfigKey,
): readonly BodyStructureFault[] {
  return FORBIDDEN_KEYS[purpose]
    .filter((key) => key in entry)
    .map((key) =>
      keyFault('CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE', [...at, key], `does not fit purpose: ${purpose}; remove it`),
    );
}

function presenceFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if (!('presence' in entry)) return [];
  const written = entry.presence;
  return typeof written === 'string' && Object.hasOwn(PRESENCE, written) ? [] : [noneOf([...at, 'presence'], PRESENCE)];
}

function countFaults(
  entry: Record<string, unknown>,
  key: keyof typeof COUNT_FLOORS,
  at: ConfigKey,
): readonly BodyStructureFault[] {
  if (!(key in entry) || isCount(entry[key], COUNT_FLOORS[key])) return [];
  return [invalidValue([...at, key], `must be a whole number from ${COUNT_FLOORS[key]}`)];
}

function invertedFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const { minCount, maxCount } = entry;
  if (!isCount(minCount, COUNT_FLOORS.minCount) || !isCount(maxCount, COUNT_FLOORS.maxCount)) return [];
  const wayOut = `has minCount ${minCount} above maxCount ${maxCount}; swap them`;
  return minCount > maxCount ? [seenAt('minCount', keyFault('CONFIG_COUNT_BOUNDS_INVERTED', at, wayOut))] : [];
}

function missingCountFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if ('minCount' in entry || 'maxCount' in entry) return [];
  const wayOut = 'is an enumeration and needs minCount or maxCount';
  return [seenAt('purpose', keyFault('CONFIG_ENUMERATION_WITHOUT_COUNT', at, wayOut))];
}

function pinnedTextFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const written = entry.pattern;
  if (!isPattern(written)) return [];
  const wayOut = 'allows one text only, and an enumeration repeats; write a pattern that several headings match';
  return isAnchoredLiteral(written) ? [keyFault('CONFIG_ENUMERATION_PINS_TEXT', [...at, 'pattern'], wayOut)] : [];
}

export function purposeFaultsFor(
  entry: Record<string, unknown>,
  purpose: HeadingPurpose,
  at: ConfigKey,
): readonly BodyStructureFault[] {
  const forbidden = forbiddenKeyFaults(entry, purpose, at);
  if (purpose === 'heading') return [...forbidden, ...presenceFaults(entry, at)];
  return [
    ...forbidden,
    ...countFaults(entry, 'minCount', at),
    ...countFaults(entry, 'maxCount', at),
    ...invertedFaults(entry, at),
    ...missingCountFaults(entry, at),
    ...pinnedTextFaults(entry, at),
  ];
}
