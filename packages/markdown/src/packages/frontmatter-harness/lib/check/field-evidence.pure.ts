import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { FieldValue } from './violation.types.ts';

export function evidenceFor(value: unknown): FieldValue {
  if (Array.isArray(value)) return { items: value.length };
  if (isMapping(value)) return { keys: Object.keys(value) };
  return value as FieldValue;
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return isMapping(value) ? Object.keys(value).length === 0 : false;
}
