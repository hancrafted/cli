import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import { compiles } from '../../../foundation/lib/config/pattern-dialect.pure.ts';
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
  itemMaxLength: true,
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
  'itemMaxLength',
];

const ALLOWED_KEYS: Record<keyof AllowedValue, true> = { value: true, intent: true };

function allowedEntryFaults(entry: unknown, at: string): readonly FrontmatterFault[] {
  if (!isMapping(entry)) return [{ code: 'CONFIG_INVALID_VALUE', location: at }];

  const unrecognised = Object.keys(entry)
    .filter((key) => !Object.hasOwn(ALLOWED_KEYS, key))
    .map((key): FrontmatterFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${at}.${key}` }));

  const valueless: readonly FrontmatterFault[] =
    'value' in entry ? [] : [{ code: 'CONFIG_INVALID_VALUE', location: `${at}.value` }];

  return [...unrecognised, ...valueless, ...intentFaults(entry, at)];
}

function allowedFaults(constraint: Record<string, unknown>, location: string): readonly FrontmatterFault[] {
  if (!('allowed' in constraint)) return [];

  const entries = constraint.allowed;
  if (!Array.isArray(entries)) return [{ code: 'CONFIG_INVALID_VALUE', location: `${location}.allowed` }];

  return entries.flatMap((entry: unknown, index: number) => allowedEntryFaults(entry, `${location}.allowed[${index}]`));
}

function patternFaults(constraint: Record<string, unknown>, location: string): readonly FrontmatterFault[] {
  const pattern = constraint.pattern;
  if (pattern === undefined) return [];
  if (typeof pattern !== 'string' || !compiles(pattern)) {
    return [{ code: 'CONFIG_INVALID_VALUE', location: `${location}.pattern` }];
  }
  if ('intent' in constraint) return [];
  return [{ code: 'CONFIG_MISSING_PATTERN_INTENT', location }];
}

function outsideVocabulary(constraint: Record<string, unknown>, key: string, permitted: Record<string, true>): boolean {
  if (!(key in constraint)) return false;
  const written = constraint[key];
  return typeof written !== 'string' || !Object.hasOwn(permitted, written);
}

function lacksFiniteBound(constraint: Record<string, unknown>, key: string): boolean {
  return key in constraint && !Number.isFinite(constraint[key]);
}

function vocabularyFaults(constraint: Record<string, unknown>, location: string): readonly FrontmatterFault[] {
  const at = (key: string): FrontmatterFault => ({ code: 'CONFIG_INVALID_VALUE', location: `${location}.${key}` });

  return [
    ...(outsideVocabulary(constraint, 'presence', PRESENCE_STATES) ? [at('presence')] : []),
    ...(outsideVocabulary(constraint, 'format', FORMATS) ? [at('format')] : []),
    ...BOUND_KEYS.filter((key) => lacksFiniteBound(constraint, key)).map(at),
  ];
}

export function constraintFaults(constraint: unknown, location: string): readonly FrontmatterFault[] {
  if (!isMapping(constraint)) return [{ code: 'CONFIG_INVALID_VALUE', location }];

  const keys = Object.keys(constraint);
  if (keys.length === 0) return [{ code: 'CONFIG_EMPTY_CONSTRAINT', location }];

  return [
    ...keys
      .filter((key) => !Object.hasOwn(CONSTRAINT_KEYS, key))
      .map((key): FrontmatterFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${location}.${key}` })),
    ...vocabularyFaults(constraint, location),
    ...intentFaults(constraint, location),
    ...allowedFaults(constraint, location),
    ...patternFaults(constraint, location),
  ];
}
