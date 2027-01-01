import type { ConfigFault, ConfigKey, ConfigSection, ShapeChecks } from '@hancrafted/kernel';

const RULE_KEYS_WITHOUT_FOLDERS = [
  'ruleId',
  'intent',
  'fileNames',
  'frontmatter',
  'fields',
  'exactlyOneOf',
  'anyOf',
  'allOf',
];
const FIELD_KEYS = [
  'presence',
  'intent',
  'allowed',
  'pattern',
  'format',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
];

type Section = Readonly<Record<string, unknown>> | undefined;
type Faults = readonly ConfigFault[];

function fieldFaults(fields: unknown, at: ConfigKey, shape: ShapeChecks): Faults {
  const { value, faults } = shape.record(fields, at, 'any');
  const ofFields = Object.entries(value).flatMap(
    ([name, field]) => shape.record(field, [...at, name], FIELD_KEYS).faults,
  );
  return [...faults, ...ofFields];
}

function ruleFaults(rule: unknown, at: ConfigKey, shape: ShapeChecks): Faults {
  const { value, faults } = shape.record(rule, at, RULE_KEYS_WITHOUT_FOLDERS);
  return value.fields === undefined ? faults : [...faults, ...fieldFaults(value.fields, [...at, 'fields'], shape)];
}

function frontmatterFaults(frontmatter: unknown, shape: ShapeChecks): Faults {
  const at = ['frontmatter'];
  const { value, faults } = shape.record(frontmatter, at, ['rules']);
  if (value.rules === undefined) return faults;
  const rules = shape.list(value.rules, [...at, 'rules'], (rule: unknown, key: ConfigKey) => ({
    value: rule,
    faults: ruleFaults(rule, key, shape),
  }));
  return [...faults, ...rules.faults];
}

export const MARKDOWN_SECTION: ConfigSection<'markdown', Section> = {
  name: 'markdown',
  defaults: undefined,
  check: (merged, shape) => {
    if (merged === undefined) return { value: undefined, faults: [] };
    const { value, faults } = shape.record(merged, [], ['frontmatter']);
    const { frontmatter } = value;
    return {
      value,
      faults: frontmatter === undefined ? faults : [...faults, ...frontmatterFaults(frontmatter, shape)],
    };
  },
};
