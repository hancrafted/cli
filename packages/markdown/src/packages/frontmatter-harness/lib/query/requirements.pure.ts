import type { FrontmatterRule } from '../../section.ts';
import type { FieldConstraints } from '../section/constraints.types.ts';
import type {
  ConstrainingRequirements,
  FieldRequirement,
  FrontmatterRequirements as Requirements,
} from './requirements.types.ts';

const CROSS_FIELD_KEYS = ['exactlyOneOf', 'anyOf', 'allOf'] as const;

function byAddress(left: FieldRequirement, right: FieldRequirement): number {
  if (left.field < right.field) return -1;
  return left.field > right.field ? 1 : 0;
}

function fieldsOf(fields: Record<string, FieldConstraints> | undefined): readonly FieldRequirement[] {
  return Object.entries(fields ?? {})
    .map(([field, constraints]) => ({ field, ...constraints }))
    .sort(byAddress);
}

function crossFieldOf(rule: FrontmatterRule): Pick<ConstrainingRequirements, 'crossField'> {
  const written = CROSS_FIELD_KEYS.filter((key) => rule[key] !== undefined);
  if (written.length === 0) return {};
  return { crossField: Object.fromEntries(written.map((key) => [key, rule[key]])) };
}

export function requirementsForRule(rule: FrontmatterRule): Requirements {
  if (rule.frontmatter === 'forbidden') return { frontmatter: 'forbidden' };

  return {
    fields: fieldsOf(rule.fields),
    ...(rule.unknownFields === undefined ? {} : { unknownFields: rule.unknownFields }),
    ...crossFieldOf(rule),
  };
}
