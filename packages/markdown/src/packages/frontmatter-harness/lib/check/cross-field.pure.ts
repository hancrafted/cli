import type { FrontmatterRule } from '../../section.ts';
import type { FrontmatterMapping } from './check.types.ts';
import { resolveAddress } from './field-address.pure.ts';
import { isEmptyValue } from './field-evidence.pure.ts';
import { FIELD_VIOLATION_CODES } from './violation.pure.ts';
import type { CrossFieldViolation } from './violation.types.ts';

function isSatisfied(address: string, data: FrontmatterMapping): boolean {
  const resolved = resolveAddress(address, data);
  if (resolved.kind !== 'sites') return false;
  return resolved.sites.some((site) => site.present && !isEmptyValue(site.value));
}

function satisfiedIn(addresses: readonly string[], data: FrontmatterMapping): readonly string[] {
  return addresses.filter((address) => isSatisfied(address, data));
}

function exactlyOneOfViolation(
  exactlyOneOf: readonly string[],
  data: FrontmatterMapping,
): CrossFieldViolation | undefined {
  const satisfied = satisfiedIn(exactlyOneOf, data);
  if (satisfied.length === 1) return undefined;
  return {
    field: null,
    satisfied,
    violation:
      satisfied.length === 0
        ? FIELD_VIOLATION_CODES.EXACTLY_ONE_OF_NONE_PRESENT
        : FIELD_VIOLATION_CODES.EXACTLY_ONE_OF_MULTIPLE_PRESENT,
    requirement: { exactlyOneOf },
  };
}

function anyOfViolation(anyOf: readonly string[], data: FrontmatterMapping): CrossFieldViolation | undefined {
  const satisfied = satisfiedIn(anyOf, data);
  if (satisfied.length > 0) return undefined;
  return { field: null, satisfied, violation: FIELD_VIOLATION_CODES.ANY_OF_UNSATISFIED, requirement: { anyOf } };
}

function allOfViolation(allOf: readonly string[], data: FrontmatterMapping): CrossFieldViolation | undefined {
  const satisfied = satisfiedIn(allOf, data);
  if (satisfied.length === allOf.length) return undefined;
  return { field: null, satisfied, violation: FIELD_VIOLATION_CODES.ALL_OF_UNSATISFIED, requirement: { allOf } };
}

export function crossFieldViolations(rule: FrontmatterRule, data: FrontmatterMapping): readonly CrossFieldViolation[] {
  const { exactlyOneOf, anyOf, allOf } = rule;

  const found = [
    exactlyOneOf === undefined ? undefined : exactlyOneOfViolation(exactlyOneOf, data),
    anyOf === undefined ? undefined : anyOfViolation(anyOf, data),
    allOf === undefined ? undefined : allOfViolation(allOf, data),
  ];

  return found.filter((one): one is CrossFieldViolation => one !== undefined);
}
