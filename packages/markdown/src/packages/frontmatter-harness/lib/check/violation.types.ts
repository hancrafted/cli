import type { FieldConstraints } from '../section/constraints.types.ts';
import type { FIELD_VIOLATION_CODES } from './violation.pure.ts';

export type FieldViolationCode = (typeof FIELD_VIOLATION_CODES)[keyof typeof FIELD_VIOLATION_CODES];

export type FieldValue = string | number | boolean | null | { items: number } | { keys: readonly string[] };

export type FrontmatterViolation =
  | FieldViolation
  | UnknownKeyViolation
  | FrontmatterForbiddenViolation
  | FrontmatterUnparseableViolation
  | CrossFieldViolation;

export interface FieldViolation {
  field: string;
  value?: FieldValue;
  violation: FieldViolationCode;
  requirement: FieldConstraints;
}

export interface UnknownKeyViolation {
  field: string;
  value?: FieldValue;
  violation: 'FRONTMATTER__UNKNOWN_KEY_FORBIDDEN';
  requirement: { unknownFields: 'forbidden'; allowedKeys: readonly string[] };
}

export interface FrontmatterForbiddenViolation {
  field: null;
  value?: FieldValue;
  violation: 'FRONTMATTER__FORBIDDEN';
  requirement: { frontmatter: 'forbidden' };
}

export interface FrontmatterUnparseableViolation {
  field: null;
  violation: 'FRONTMATTER__UNPARSEABLE';
}

export interface CrossFieldViolationOf<Key extends string, Code extends string> {
  field: null;
  satisfied: readonly string[];
  violation: Code;
  requirement: Record<Key, readonly string[]>;
}

export type CrossFieldViolation =
  | CrossFieldViolationOf<
      'exactlyOneOf',
      'FRONTMATTER__EXACTLY_ONE_OF_NONE_PRESENT' | 'FRONTMATTER__EXACTLY_ONE_OF_MULTIPLE_PRESENT'
    >
  | CrossFieldViolationOf<'anyOf', 'FRONTMATTER__ANY_OF_UNSATISFIED'>
  | CrossFieldViolationOf<'allOf', 'FRONTMATTER__ALL_OF_UNSATISFIED'>;
