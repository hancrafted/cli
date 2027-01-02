import type { ConfigKey } from '@hancrafted/kernel';

import { noList, noMap, noRules, unrecognisedKeys } from '../../../foundation/lib/config/key-faults.pure.ts';
import { duplicateIdFaults } from '../../../foundation/lib/config/rule-id-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { FrontmatterConfig } from '../../section.ts';
import type { FrontmatterFault } from './fault.types.ts';
import { ruleFaults } from './rule-faults.pure.ts';
import { moduleInstructionFaults } from './stale-instruction-faults.pure.ts';

const SECTION: ConfigKey = ['frontmatter'];
const RULES: ConfigKey = [...SECTION, 'rules'];

const SECTION_KEYS: Record<keyof FrontmatterConfig, true> = { rules: true, staleInstruction: true };

function rulesFaults({ rules, staleInstruction }: Record<string, unknown>): readonly FrontmatterFault[] {
  if (rules === undefined) return [noRules(RULES)];
  if (!Array.isArray(rules)) return [noList(RULES)];
  if (rules.length === 0) return [noRules(RULES)];
  return [
    ...duplicateIdFaults(rules, RULES),
    ...rules.flatMap((rule, index) => ruleFaults(rule, [...RULES, index], staleInstruction)),
  ];
}

export function sectionFaults(section: unknown): readonly FrontmatterFault[] {
  if (!isMapping(section)) return [noMap(SECTION)];
  return [
    ...unrecognisedKeys(section, SECTION_KEYS, SECTION),
    ...moduleInstructionFaults(section, SECTION),
    ...rulesFaults(section),
  ];
}
