import type { ConfigKey } from '@hancrafted/kernel';

import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  invalidValue,
  keyFault,
  noList,
  noMap,
  noneOf,
  unrecognisedKeys,
} from '../../../foundation/lib/config/key-faults.pure.ts';
import { patternWayOut } from '../../../foundation/lib/config/pattern-dialect.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { HeadingEntry, HeadingPurpose } from '../../section.ts';
import { closesSpine } from '../section/spine-closure.pure.ts';
import { allowedFaults, writesAllowedList } from './allowed-faults.pure.ts';
import { mayHoldFaults } from './block-kind-faults.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { isPattern } from './pattern-dialect.pure.ts';
import { purposeFaultsFor } from './purpose-faults.pure.ts';

const HEADING_KEYS: Record<keyof HeadingEntry, true> = {
  purpose: true,
  level: true,
  pattern: true,
  allowed: true,
  presence: true,
  minCount: true,
  maxCount: true,
  mayHold: true,
  intent: true,
  headings: true,
};

const LEVEL = 'must be a heading level from 1 to 6';

export const UNUSED_MAX_LEVEL = 'says nothing beside unknownHeadings: forbidden; remove it';

const PURPOSES: Record<HeadingPurpose, true> = { heading: true, enumeration: true };

export function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 6;
}

function isPurpose(value: unknown): value is HeadingPurpose {
  return typeof value === 'string' && Object.hasOwn(PURPOSES, value);
}

function levelFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  return isLevel(entry.level) ? [] : [invalidValue([...at, 'level'], LEVEL)];
}

function purposeFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  return isPurpose(entry.purpose) ? [] : [noneOf([...at, 'purpose'], PURPOSES)];
}

function patternFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if (!('pattern' in entry) || isPattern(entry.pattern)) return [];
  return [invalidValue([...at, 'pattern'], patternWayOut(entry.pattern))];
}

function patternWithAllowedFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const wayOut = 'and pattern both limit the heading text; keep one of the two';
  return isPattern(entry.pattern) && writesAllowedList(entry)
    ? [keyFault('CONFIG_PATTERN_WITH_ALLOWED', [...at, 'allowed'], wayOut)]
    : [];
}

function beyondMaxLevelFaults(
  entry: Record<string, unknown>,
  at: ConfigKey,
  maxLevel: number | undefined,
): readonly BodyStructureFault[] {
  if (maxLevel === undefined || !isLevel(entry.level) || entry.level <= maxLevel) return [];
  const wayOut = `${entry.level} is deeper than maxLevel ${maxLevel}; change one of the two`;
  return [keyFault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', [...at, 'level'], wayOut)];
}

interface EntryContext {
  maxLevel: number | undefined;
  parentLevel: number | undefined;
}

function notDeeperFaults(
  entry: Record<string, unknown>,
  at: ConfigKey,
  parentLevel: number | undefined,
): readonly BodyStructureFault[] {
  if (parentLevel === undefined || !isLevel(entry.level) || entry.level > parentLevel) return [];
  const wayOut = `${entry.level} must be deeper than the level ${parentLevel} of the heading above it`;
  return [keyFault('CONFIG_NESTED_ENTRY_NOT_DEEPER', [...at, 'level'], wayOut)];
}

function headingEntryFaults(
  entry: Record<string, unknown>,
  at: ConfigKey,
  context: EntryContext,
): readonly BodyStructureFault[] {
  return [
    ...unrecognisedKeys(entry, HEADING_KEYS, at),
    ...purposeFaults(entry, at),
    ...levelFaults(entry, at),
    ...patternFaults(entry, at),
    ...allowedFaults(entry, at),
    ...patternWithAllowedFaults(entry, at),
    ...(isPurpose(entry.purpose) ? purposeFaultsFor(entry, entry.purpose, at) : []),
    ...intentFaults(entry, at),
    ...mayHoldFaults(entry, at),
    ...beyondMaxLevelFaults(entry, at, context.maxLevel),
    ...notDeeperFaults(entry, at, context.parentLevel),
    ...listFaults(entry, at, {
      maxLevel: context.maxLevel,
      parentLevel: isLevel(entry.level) ? entry.level : undefined,
    }),
  ];
}

function listFaults(
  carrier: Record<string, unknown>,
  at: ConfigKey,
  context: EntryContext,
): readonly BodyStructureFault[] {
  if (!('headings' in carrier)) return [];
  const key = [...at, 'headings'];
  const headings = carrier.headings;
  if (!Array.isArray(headings)) return [noList(key)];
  if (headings.length === 0) return [keyFault('CONFIG_EMPTY_CONSTRAINT', key, 'must hold at least one heading')];
  return headings.flatMap((entry, index) => {
    const place = [...key, index];
    return isMapping(entry) ? headingEntryFaults(entry, place, context) : [noMap(place)];
  });
}

export function maxLevelFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if (!('maxLevel' in rule) || isLevel(rule.maxLevel)) return [];
  return [invalidValue([...at, 'maxLevel'], closesSpine(rule) ? UNUSED_MAX_LEVEL : LEVEL)];
}

export function headingsFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const maxLevel = isLevel(rule.maxLevel) && !closesSpine(rule) ? rule.maxLevel : undefined;
  return listFaults(rule, at, { maxLevel, parentLevel: undefined });
}
