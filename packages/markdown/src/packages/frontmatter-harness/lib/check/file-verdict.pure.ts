import type { Frontmatter } from '../../../foundation/read-corpus.ts';
import type { FrontmatterRule } from '../../section.ts';
import { crossFieldViolations } from './cross-field.pure.ts';
import { fieldViolations } from './field-constraint.pure.ts';
import { evidenceFor } from './field-evidence.pure.ts';
import { unknownKeyViolations } from './unknown-key.pure.ts';
import { FIELD_VIOLATION_CODES } from './violation.pure.ts';
import type { FrontmatterViolation as Violation } from './violation.types.ts';

const FORBIDS = { frontmatter: 'forbidden' } as const;

function forbiddenVerdict(data: Frontmatter): readonly Violation[] {
  if (data.kind === 'absent') return [];
  if (data.kind === 'unparseable' || data.kind === 'unterminated') {
    return [{ field: null, violation: FIELD_VIOLATION_CODES.FORBIDDEN, requirement: FORBIDS }];
  }
  return [
    {
      field: null,
      value: evidenceFor(data.data),
      violation: FIELD_VIOLATION_CODES.FORBIDDEN,
      requirement: FORBIDS,
    },
  ];
}

export function violationsForFile(data: Frontmatter, rule: FrontmatterRule): readonly Violation[] {
  if (rule.frontmatter === 'forbidden') return forbiddenVerdict(data);

  if (data.kind === 'unparseable' || data.kind === 'unterminated')
    return [{ field: null, violation: 'FRONTMATTER__UNPARSEABLE' }];

  const mapping = data.kind === 'absent' ? {} : data.data;

  const fields = Object.entries(rule.fields ?? {}).flatMap(([address, constraints]) =>
    fieldViolations(address, constraints, mapping),
  );

  return [...fields, ...crossFieldViolations(rule, mapping), ...unknownKeyViolations(rule, mapping)];
}
