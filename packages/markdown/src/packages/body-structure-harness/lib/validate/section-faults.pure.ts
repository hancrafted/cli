import type { ConfigKey } from '@hancrafted/kernel';

import { intentFaults, RULE_INTENT } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  keyFault,
  noList,
  noMap,
  noRuleId,
  noRules,
  ruleWithoutIntent,
  seenAt,
  unrecognisedKeys,
} from '../../../foundation/lib/config/key-faults.pure.ts';
import { duplicateIdFaults } from '../../../foundation/lib/config/rule-id-faults.pure.ts';
import {
  axisFaults,
  exclusionFaults,
  selectorMissingFaults,
  tokensBy,
} from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { BodyStructureConfig, BodyStructureRule } from '../../section.ts';
import { writesClosureBeyondDefault } from '../section/spine-closure.pure.ts';
import { closedSpineFaults, unknownHeadingsFaults } from './closed-spine-faults.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { headingsFaults, maxLevelFaults } from './spine-faults.pure.ts';

const SECTION: ConfigKey = ['bodyStructure'];
const RULES: ConfigKey = [...SECTION, 'rules'];

const SECTION_KEYS: Record<keyof BodyStructureConfig, true> = { rules: true };

const RULE_KEYS: Record<keyof BodyStructureRule, true> = {
  ruleId: true,
  intent: true,
  folders: true,
  fileNames: true,
  documentTypes: true,
  exclude: true,
  maxLevel: true,
  unknownHeadings: true,
  headings: true,
};

const TYPES_AXIS = {
  documentTypes: tokensBy(
    (token) => (token === '' ? '"" is no document type; write its name, such as report' : undefined),
    'must name at least one document type, such as report',
  ),
};

function identityFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const isNamed = typeof rule.ruleId === 'string' && rule.ruleId !== '';
  return [
    ...(isNamed ? [] : [noRuleId([...at, 'ruleId'])]),
    ...('intent' in rule ? intentFaults(rule, at, RULE_INTENT) : [ruleWithoutIntent(at)]),
  ];
}

function payloadFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if ('maxLevel' in rule || 'headings' in rule || writesClosureBeyondDefault(rule)) return [];
  const wayOut = 'asks for nothing; add headings, maxLevel or unknownHeadings: forbidden';
  return [seenAt('headings', keyFault('CONFIG_EMPTY_CONSTRAINT', at, wayOut))];
}

function ruleFaults(rule: unknown, at: ConfigKey): readonly BodyStructureFault[] {
  if (!isMapping(rule)) return [noMap(at)];
  return [
    ...unrecognisedKeys(rule, RULE_KEYS, at),
    ...identityFaults(rule, at),
    ...selectorMissingFaults(rule, at, TYPES_AXIS),
    ...axisFaults(rule, at, TYPES_AXIS),
    ...exclusionFaults(rule, at),
    ...payloadFaults(rule, at),
    ...maxLevelFaults(rule, at),
    ...unknownHeadingsFaults(rule, at),
    ...closedSpineFaults(rule, at),
    ...headingsFaults(rule, at),
  ];
}

function rulesFaults({ rules }: Record<string, unknown>): readonly BodyStructureFault[] {
  if (rules === undefined) return [noRules(RULES)];
  if (!Array.isArray(rules)) return [noList(RULES)];
  if (rules.length === 0) return [noRules(RULES)];
  return [...duplicateIdFaults(rules, RULES), ...rules.flatMap((rule, index) => ruleFaults(rule, [...RULES, index]))];
}

export function sectionFaults(section: unknown): readonly BodyStructureFault[] {
  if (!isMapping(section)) return [noMap(SECTION)];
  return [...unrecognisedKeys(section, SECTION_KEYS, SECTION), ...rulesFaults(section)];
}

export function isBodyStructureConfig(section: unknown): section is BodyStructureConfig {
  return sectionFaults(section).length === 0;
}
