import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  axisFaults,
  exclusionFaults,
  invalidValue,
  selectorMissingFaults,
  unrecognisedKeys,
} from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { BodyStructureConfig, BodyStructureRule } from '../../section.ts';
import { writesClosureBeyondDefault } from '../section/spine-closure.pure.ts';
import { closedSpineFaults, undefinedHeadingsFaults } from './closed-spine-faults.pure.ts';
import { fault } from './fault.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { headingsFaults, maxLevelFaults } from './spine-faults.pure.ts';

const SECTION = 'body-structure';
const RULES = `${SECTION}.rules`;

const SECTION_KEYS: Record<keyof BodyStructureConfig, true> = { rules: true };

const RULE_KEYS: Record<keyof BodyStructureRule, true> = {
  ruleId: true,
  intent: true,
  folders: true,
  fileNames: true,
  types: true,
  excludeFiles: true,
  maxLevel: true,
  undefinedHeadings: true,
  headings: true,
};

const TYPES_AXIS = { types: (tokens: readonly string[]) => tokens.length > 0 && tokens.every((token) => token !== '') };

function identityFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  const named = typeof rule.ruleId === 'string' && rule.ruleId !== '';
  return [
    ...(named ? [] : [invalidValue(`${at}.ruleId`)]),
    ...('intent' in rule ? intentFaults(rule, at) : [fault('CONFIG_MISSING_RULE_INTENT', at)]),
  ];
}

function payloadFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  const payload = 'maxLevel' in rule || 'headings' in rule || writesClosureBeyondDefault(rule);
  return payload ? [] : [fault('CONFIG_EMPTY_CONSTRAINT', at)];
}

function ruleFaults(rule: unknown, at: string): readonly BodyStructureFault[] {
  if (!isMapping(rule)) return [invalidValue(at)];
  return [
    ...unrecognisedKeys(rule, RULE_KEYS, at),
    ...identityFaults(rule, at),
    ...selectorMissingFaults(rule, at, TYPES_AXIS),
    ...axisFaults(rule, at, TYPES_AXIS),
    ...exclusionFaults(rule, at),
    ...payloadFaults(rule, at),
    ...maxLevelFaults(rule, at),
    ...undefinedHeadingsFaults(rule, at),
    ...closedSpineFaults(rule, at),
    ...headingsFaults(rule, at),
  ];
}

function duplicateIdFaults(rules: readonly unknown[]): readonly BodyStructureFault[] {
  const claimed = new Set<string>();
  const faults: BodyStructureFault[] = [];
  rules.forEach((rule, index) => {
    if (!isMapping(rule) || typeof rule.ruleId !== 'string') return;
    if (claimed.has(rule.ruleId)) faults.push(fault('CONFIG_DUPLICATE_RULE_ID', `${RULES}[${index}].ruleId`));
    claimed.add(rule.ruleId);
  });
  return faults;
}

export function sectionFaults(section: unknown): readonly BodyStructureFault[] {
  if (!isMapping(section)) return [invalidValue(SECTION)];

  const keys = unrecognisedKeys(section, SECTION_KEYS, SECTION);
  const rules = section.rules;
  if (rules === undefined) return [...keys, fault('CONFIG_EMPTY_RULE_LIST', RULES)];
  if (!Array.isArray(rules)) return [...keys, invalidValue(RULES)];
  if (rules.length === 0) return [...keys, fault('CONFIG_EMPTY_RULE_LIST', RULES)];

  return [
    ...keys,
    ...duplicateIdFaults(rules),
    ...rules.flatMap((rule, index) => ruleFaults(rule, `${RULES}[${index}]`)),
  ];
}

export function isBodyStructureConfig(section: unknown): section is BodyStructureConfig {
  return sectionFaults(section).length === 0;
}
