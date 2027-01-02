import type { FrontmatterRule } from '../../section.ts';
import type { FrontmatterMapping } from './check.types.ts';
import { evidenceFor } from './field-evidence.pure.ts';
import { FIELD_VIOLATION_CODES } from './violation.pure.ts';
import type { UnknownKeyViolation } from './violation.types.ts';

const SET_KEYS = ['exactlyOneOf', 'anyOf', 'allOf'] as const;

function topLevelSegment(address: string): string {
  const [head] = address.split(/[.[]/, 1);
  return head;
}

function allowedKeysFor(rule: FrontmatterRule): readonly string[] {
  const addresses = [...Object.keys(rule.fields ?? {}), ...SET_KEYS.flatMap((key) => rule[key] ?? [])];
  return [...new Set(addresses.map(topLevelSegment))];
}

export function unknownKeyViolations(rule: FrontmatterRule, data: FrontmatterMapping): readonly UnknownKeyViolation[] {
  if (rule.unknownFields !== 'forbidden') return [];

  const allowedKeys = allowedKeysFor(rule);
  return Object.keys(data)
    .filter((key) => !allowedKeys.includes(key))
    .map((key) => ({
      field: key,
      value: evidenceFor(data[key]),
      violation: FIELD_VIOLATION_CODES.UNKNOWN_KEY_FORBIDDEN,
      requirement: { unknownFields: 'forbidden' as const, allowedKeys },
    }));
}
