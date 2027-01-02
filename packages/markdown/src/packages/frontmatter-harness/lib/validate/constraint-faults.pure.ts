import type { ConfigKey } from '@hancrafted/kernel';

import { intentFaults, PATTERN_INTENT } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  invalidValue,
  keyFault,
  noList,
  noMap,
  noneOf,
  seenAt,
  unrecognisedKeys,
} from '../../../foundation/lib/config/key-faults.pure.ts';
import { compiles, patternWayOut } from '../../../foundation/lib/config/pattern-dialect.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { AllowedValue, FieldConstraints, Format } from '../section/constraints.types.ts';
import type { FrontmatterFault } from './fault.types.ts';

const CONSTRAINT_KEYS: Record<keyof FieldConstraints, true> = {
  presence: true,
  minLength: true,
  maxLength: true,
  format: true,
  pattern: true,
  minItems: true,
  maxItems: true,
  maxItemLength: true,
  allowed: true,
  intent: true,
};

const PRESENCE_STATES: Record<NonNullable<FieldConstraints['presence']>, true> = {
  required: true,
  optional: true,
  forbidden: true,
};

const FORMATS: Record<Format, true> = { datetime: true, uri: true, actor: true };

const BOUND_KEYS: readonly (keyof FieldConstraints)[] = [
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'maxItemLength',
];

const ALLOWED_KEYS: Record<keyof AllowedValue, true> = { value: true, intent: true };

function allowedEntryFaults(entry: unknown, at: ConfigKey): readonly FrontmatterFault[] {
  if (!isMapping(entry)) return [invalidValue(at, 'must be a map with a value, such as { value: report }')];

  return [
    ...unrecognisedKeys(entry, ALLOWED_KEYS, at),
    ...('value' in entry ? [] : [invalidValue([...at, 'value'], 'is missing; write the allowed value')]),
    ...intentFaults(entry, at),
  ];
}

function allowedFaults(constraint: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  if (!('allowed' in constraint)) return [];

  const key = [...at, 'allowed'];
  const entries = constraint.allowed;
  if (!Array.isArray(entries)) return [noList(key)];
  return entries.flatMap((entry: unknown, index: number) => allowedEntryFaults(entry, [...key, index]));
}

function patternFaults(constraint: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  const pattern = constraint.pattern;
  if (pattern === undefined) return [];
  if (typeof pattern !== 'string' || !compiles(pattern)) {
    return [invalidValue([...at, 'pattern'], patternWayOut(pattern))];
  }
  if ('intent' in constraint) return [];
  const wayOut = 'has a pattern and needs an intent that says it in words';
  return [seenAt('pattern', keyFault('CONFIG_MISSING_PATTERN_INTENT', at, wayOut))];
}

function outsideVocabulary(constraint: Record<string, unknown>, key: string, permitted: Record<string, true>): boolean {
  if (!(key in constraint)) return false;
  const written = constraint[key];
  return typeof written !== 'string' || !Object.hasOwn(permitted, written);
}

function lacksFiniteBound(constraint: Record<string, unknown>, key: string): boolean {
  return key in constraint && !Number.isFinite(constraint[key]);
}

function vocabularyFaults(constraint: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  const choices = Object.entries({ presence: PRESENCE_STATES, format: FORMATS })
    .filter(([key, options]) => outsideVocabulary(constraint, key, options))
    .map(([key, options]) => noneOf([...at, key], options));
  const bounds = BOUND_KEYS.filter((key) => lacksFiniteBound(constraint, key));
  return [...choices, ...bounds.map((key) => invalidValue([...at, key], 'must be a number'))];
}

export function constraintFaults(constraint: unknown, at: ConfigKey): readonly FrontmatterFault[] {
  if (!isMapping(constraint)) return [noMap(at)];
  if (Object.keys(constraint).length === 0) {
    return [
      keyFault('CONFIG_EMPTY_CONSTRAINT', at, 'asks for nothing; add a key such as presence, or remove the field'),
    ];
  }

  return [
    ...unrecognisedKeys(constraint, CONSTRAINT_KEYS, at),
    ...vocabularyFaults(constraint, at),
    ...intentFaults(constraint, at, 'pattern' in constraint ? PATTERN_INTENT : undefined),
    ...allowedFaults(constraint, at),
    ...patternFaults(constraint, at),
  ];
}
