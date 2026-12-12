import { invalidValue } from '../../../foundation/lib/config/selector-faults.pure.ts';
import type { HeadingEntry, HeadingPresence, HeadingPurpose } from '../../section.ts';
import { fault } from './fault.pure.ts';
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
  at: string,
): readonly BodyStructureFault[] {
  return FORBIDDEN_KEYS[purpose]
    .filter((key) => key in entry)
    .map((key) => fault('CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE', `${at}.${key}`));
}

function presenceFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  if (!('presence' in entry)) return [];
  const written = entry.presence;
  return typeof written === 'string' && Object.hasOwn(PRESENCE, written) ? [] : [invalidValue(`${at}.presence`)];
}

function countFaults(
  entry: Record<string, unknown>,
  key: keyof typeof COUNT_FLOORS,
  at: string,
): readonly BodyStructureFault[] {
  if (!(key in entry) || isCount(entry[key], COUNT_FLOORS[key])) return [];
  return [invalidValue(`${at}.${key}`)];
}

function invertedFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  const { minCount, maxCount } = entry;
  if (!isCount(minCount, COUNT_FLOORS.minCount) || !isCount(maxCount, COUNT_FLOORS.maxCount)) return [];
  return minCount > maxCount ? [fault('CONFIG_COUNT_BOUNDS_INVERTED', at)] : [];
}

function missingCountFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return 'minCount' in entry || 'maxCount' in entry ? [] : [fault('CONFIG_ENUMERATION_WITHOUT_COUNT', at)];
}

function pinnedTextFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  const written = entry.pattern;
  if (!isPattern(written)) return [];
  return isAnchoredLiteral(written) ? [fault('CONFIG_ENUMERATION_PINS_TEXT', `${at}.pattern`)] : [];
}

export function purposeFaultsFor(
  entry: Record<string, unknown>,
  purpose: HeadingPurpose,
  at: string,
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
