import { dialectPattern } from '../../../foundation/lib/config/pattern-dialect.pure.ts';
import type { FieldConstraints } from '../section/constraints.types.ts';
import type { AddressSite, FrontmatterMapping } from './check.types.ts';
import { resolveAddress } from './field-address.pure.ts';
import { evidenceFor, isEmptyValue } from './field-evidence.pure.ts';
import { matchesFormat } from './value-format.pure.ts';
import { FIELD_VIOLATION_CODES } from './violation.pure.ts';
import type { FieldViolation, FieldViolationCode } from './violation.types.ts';

const STRING_KEYS = ['minLength', 'maxLength', 'format', 'pattern'] as const;

const LIST_KEYS = ['minItems', 'maxItems', 'itemMaxLength'] as const;

function reportFor(requirement: FieldConstraints) {
  return function report(field: string, code: FieldViolationCode, value?: { of: unknown }): FieldViolation {
    if (value === undefined) return { field, violation: code, requirement };
    return { field, value: evidenceFor(value.of), violation: code, requirement };
  };
}

function asks(constraints: FieldConstraints, keys: readonly (keyof FieldConstraints)[]): boolean {
  return keys.some((key) => constraints[key] !== undefined);
}

function collides(constraints: FieldConstraints, value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return asks(constraints, LIST_KEYS);
  if (Array.isArray(value)) return asks(constraints, STRING_KEYS);
  return asks(constraints, STRING_KEYS) || asks(constraints, LIST_KEYS);
}

function lengthViolations(field: string, constraints: FieldConstraints, value: string): FieldViolation[] {
  const report = reportFor(constraints);
  const { minLength, maxLength } = constraints;
  const failures: FieldViolation[] = [];

  if (minLength !== undefined && value.length < minLength) {
    failures.push(report(field, FIELD_VIOLATION_CODES.VALUE_TOO_SHORT, { of: value }));
  }
  if (maxLength !== undefined && value.length > maxLength) {
    failures.push(report(field, FIELD_VIOLATION_CODES.VALUE_TOO_LONG, { of: value }));
  }
  return failures;
}

function formatViolations(field: string, constraints: FieldConstraints, value: string): FieldViolation[] {
  const report = reportFor(constraints);
  const { format, pattern } = constraints;
  const failures: FieldViolation[] = [];

  if (format !== undefined && !matchesFormat(format, value)) {
    failures.push(report(field, FIELD_VIOLATION_CODES.FORMAT_MISMATCH, { of: value }));
  }
  if (pattern !== undefined && !dialectPattern(pattern).test(value)) {
    failures.push(report(field, FIELD_VIOLATION_CODES.PATTERN_MISMATCH, { of: value }));
  }
  return failures;
}

function countViolations(field: string, constraints: FieldConstraints, entries: readonly unknown[]): FieldViolation[] {
  const report = reportFor(constraints);
  const { minItems, maxItems } = constraints;
  const failures: FieldViolation[] = [];

  if (minItems !== undefined && entries.length < minItems) {
    failures.push(report(field, FIELD_VIOLATION_CODES.TOO_FEW_ITEMS, { of: entries }));
  }
  if (maxItems !== undefined && entries.length > maxItems) {
    failures.push(report(field, FIELD_VIOLATION_CODES.TOO_MANY_ITEMS, { of: entries }));
  }
  return failures;
}

function entryViolations(field: string, constraints: FieldConstraints, entries: readonly unknown[]): FieldViolation[] {
  const report = reportFor(constraints);
  const { itemMaxLength } = constraints;
  if (itemMaxLength === undefined) return [];

  return entries.flatMap((entry, index) => {
    if (typeof entry !== 'string' || entry.length <= itemMaxLength) return [];
    return [report(`${field}[${index}]`, FIELD_VIOLATION_CODES.ITEM_TOO_LONG, { of: entry })];
  });
}

function allowedViolations(field: string, constraints: FieldConstraints, value: unknown): FieldViolation[] {
  const report = reportFor(constraints);
  const { allowed } = constraints;
  if (allowed === undefined || allowed.some((entry) => entry.value === value)) return [];
  return [report(field, FIELD_VIOLATION_CODES.VALUE_NOT_ALLOWED, { of: value })];
}

function presenceViolations(site: AddressSite, constraints: FieldConstraints): FieldViolation[] {
  const report = reportFor(constraints);
  const { presence } = constraints;
  const failures: FieldViolation[] = [];

  if (presence === 'forbidden') {
    failures.push(report(site.field, FIELD_VIOLATION_CODES.FORBIDDEN_FIELD_PRESENT, { of: site.value }));
  }
  if (presence === 'required' && isEmptyValue(site.value)) {
    failures.push(report(site.field, FIELD_VIOLATION_CODES.EMPTY_REQUIRED_FIELD, { of: site.value }));
  }
  return failures;
}

function shapeViolations(site: AddressSite, constraints: FieldConstraints): FieldViolation[] {
  const { field, value } = site;
  if (typeof value === 'string') {
    return [...lengthViolations(field, constraints, value), ...formatViolations(field, constraints, value)];
  }
  if (Array.isArray(value)) {
    return [...countViolations(field, constraints, value), ...entryViolations(field, constraints, value)];
  }
  return [];
}

function siteViolations(site: AddressSite, constraints: FieldConstraints): FieldViolation[] {
  const report = reportFor(constraints);

  if (!site.present) {
    return constraints.presence === 'required'
      ? [report(site.field, FIELD_VIOLATION_CODES.MISSING_REQUIRED_FIELD)]
      : [];
  }

  const presence = presenceViolations(site, constraints);

  if (site.value === null || site.value === undefined) {
    return presence;
  }

  if (collides(constraints, site.value)) {
    return [...presence, report(site.field, FIELD_VIOLATION_CODES.CONSTRAINT_SHAPE_MISMATCH, { of: site.value })];
  }

  return [
    ...presence,
    ...shapeViolations(site, constraints),
    ...allowedViolations(site.field, constraints, site.value),
  ];
}

export function fieldViolations(
  address: string,
  constraints: FieldConstraints,
  data: FrontmatterMapping,
): readonly FieldViolation[] {
  const resolved = resolveAddress(address, data);
  if (resolved.kind === 'vacuous') return [];

  if (resolved.kind === 'shape-mismatch') {
    return [reportFor(constraints)(address, FIELD_VIOLATION_CODES.CONSTRAINT_SHAPE_MISMATCH)];
  }

  return resolved.sites.flatMap((site) => siteViolations(site, constraints));
}
