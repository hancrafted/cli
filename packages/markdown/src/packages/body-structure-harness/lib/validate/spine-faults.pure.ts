import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import { invalidValue, unrecognisedKeys } from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { HeadingEntry, HeadingPurpose } from '../../section.ts';
import { closesSpine } from '../section/spine-closure.pure.ts';
import { allowedFaults, writesAllowedList } from './allowed-faults.pure.ts';
import { mayHoldFaults } from './block-kind-faults.pure.ts';
import { fault } from './fault.pure.ts';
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

const PURPOSES: Record<HeadingPurpose, true> = { heading: true, enumeration: true };

export function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 6;
}

function isPurpose(value: unknown): value is HeadingPurpose {
  return typeof value === 'string' && Object.hasOwn(PURPOSES, value);
}

function levelFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return isLevel(entry.level) ? [] : [invalidValue(`${at}.level`)];
}

function purposeFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return isPurpose(entry.purpose) ? [] : [invalidValue(`${at}.purpose`)];
}

function patternFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return 'pattern' in entry && !isPattern(entry.pattern) ? [invalidValue(`${at}.pattern`)] : [];
}

function patternWithAllowedFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return isPattern(entry.pattern) && writesAllowedList(entry)
    ? [fault('CONFIG_PATTERN_WITH_ALLOWED', `${at}.allowed`)]
    : [];
}

function beyondMaxLevelFaults(
  entry: Record<string, unknown>,
  at: string,
  maxLevel: number | undefined,
): readonly BodyStructureFault[] {
  if (maxLevel === undefined || !isLevel(entry.level) || entry.level <= maxLevel) return [];
  return [fault('CONFIG_ENTRY_BEYOND_MAX_LEVEL', `${at}.level`)];
}

interface EntryContext {
  maxLevel: number | undefined;
  parentLevel: number | undefined;
}

function notDeeperFaults(
  entry: Record<string, unknown>,
  at: string,
  parentLevel: number | undefined,
): readonly BodyStructureFault[] {
  if (parentLevel === undefined || !isLevel(entry.level) || entry.level > parentLevel) return [];
  return [fault('CONFIG_NESTED_ENTRY_NOT_DEEPER', `${at}.level`)];
}

function headingEntryFaults(
  entry: Record<string, unknown>,
  at: string,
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
  at: string,
  context: EntryContext,
): readonly BodyStructureFault[] {
  if (!('headings' in carrier)) return [];
  const headings = carrier.headings;
  if (!Array.isArray(headings)) return [invalidValue(`${at}.headings`)];
  if (headings.length === 0) return [fault('CONFIG_EMPTY_CONSTRAINT', `${at}.headings`)];
  return headings.flatMap((entry, index) => {
    const location = `${at}.headings[${index}]`;
    return isMapping(entry) ? headingEntryFaults(entry, location, context) : [invalidValue(location)];
  });
}

export function maxLevelFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return 'maxLevel' in rule && !isLevel(rule.maxLevel) ? [invalidValue(`${at}.maxLevel`)] : [];
}

export function headingsFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  const maxLevel = isLevel(rule.maxLevel) && !closesSpine(rule) ? rule.maxLevel : undefined;
  return listFaults(rule, at, { maxLevel, parentLevel: undefined });
}
