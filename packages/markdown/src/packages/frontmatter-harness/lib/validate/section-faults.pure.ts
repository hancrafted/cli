import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { FrontmatterConfig } from '../../section.ts';
import { assessBlockFaults } from './assess-faults.pure.ts';
import type { FrontmatterFault } from './fault.types.ts';
import { ruleFaults } from './rule-faults.pure.ts';

const SECTION = 'frontmatter';
const RULES = `${SECTION}.rules`;
const ASSESS = `${SECTION}.assess`;

const SECTION_KEYS: Record<keyof FrontmatterConfig, true> = { rules: true, assess: true };

function duplicateIdFaults(rules: readonly unknown[]): readonly FrontmatterFault[] {
  const claimed = new Set<string>();
  const faults: FrontmatterFault[] = [];
  rules.forEach((rule, index) => {
    if (!isMapping(rule) || typeof rule.ruleId !== 'string') return;
    if (claimed.has(rule.ruleId))
      faults.push({ code: 'CONFIG_DUPLICATE_RULE_ID', location: `${RULES}[${index}].ruleId` });
    claimed.add(rule.ruleId);
  });
  return faults;
}

export function sectionFaults(section: unknown): readonly FrontmatterFault[] {
  if (!isMapping(section)) return [{ code: 'CONFIG_INVALID_VALUE', location: SECTION }];

  const unrecognised = Object.keys(section)
    .filter((key) => !Object.hasOwn(SECTION_KEYS, key))
    .map((key): FrontmatterFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${SECTION}.${key}` }));

  const assess = assessBlockFaults(section.assess, ASSESS);

  const rules = section.rules;
  if (rules === undefined) return [...unrecognised, ...assess, { code: 'CONFIG_EMPTY_RULE_LIST', location: RULES }];
  if (!Array.isArray(rules)) return [...unrecognised, ...assess, { code: 'CONFIG_INVALID_VALUE', location: RULES }];
  if (rules.length === 0) return [...unrecognised, ...assess, { code: 'CONFIG_EMPTY_RULE_LIST', location: RULES }];

  return [
    ...unrecognised,
    ...assess,
    ...duplicateIdFaults(rules),
    ...rules.flatMap((rule, index) => ruleFaults(rule, `${RULES}[${index}]`, section.assess)),
  ];
}
