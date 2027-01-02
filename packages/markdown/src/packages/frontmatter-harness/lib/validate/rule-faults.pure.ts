import type { ConfigKey } from '@hancrafted/kernel';

import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  keyFault,
  noMap,
  noneOf,
  noRuleId,
  ruleWithoutIntent,
  seenAt,
  unrecognisedKeys,
} from '../../../foundation/lib/config/key-faults.pure.ts';
import {
  exclusionFaults,
  isStringList,
  noStringList,
  selectorMissingFaults,
  tokenFaults,
} from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { FrontmatterRule, NoFrontmatterPayload, UnknownFields } from '../../section.ts';
import { constraintFaults } from './constraint-faults.pure.ts';
import type { FrontmatterFault } from './fault.types.ts';
import { ruleInstructionFaults, unusedInstructionFaults } from './stale-instruction-faults.pure.ts';

const RULE_KEYS: Record<keyof FrontmatterRule, true> = {
  ruleId: true,
  folders: true,
  fileNames: true,
  exclude: true,
  intent: true,
  frontmatter: true,
  fields: true,
  unknownFields: true,
  exactlyOneOf: true,
  anyOf: true,
  allOf: true,
  staleInstruction: true,
};

const PAYLOAD_KEYS: Record<Exclude<keyof NoFrontmatterPayload, 'frontmatter'>, true> = {
  fields: true,
  unknownFields: true,
  exactlyOneOf: true,
  anyOf: true,
  allOf: true,
  staleInstruction: true,
};

const LIST_KEYS: readonly string[] = ['folders', 'fileNames', 'exactlyOneOf', 'anyOf', 'allOf'];

const UNKNOWN_FIELDS_STATES: Record<UnknownFields, true> = { allowed: true, forbidden: true };

function identityFaults(rule: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  const isNamed = typeof rule.ruleId === 'string' && rule.ruleId !== '';
  return [
    ...(isNamed ? [] : [noRuleId([...at, 'ruleId'])]),
    ...('intent' in rule ? intentFaults(rule, at) : [ruleWithoutIntent(at)]),
  ];
}

function choiceFaults(
  rule: Record<string, unknown>,
  [key, options]: readonly [string, object],
  at: ConfigKey,
): readonly FrontmatterFault[] {
  if (!(key in rule)) return [];
  const written = rule[key];
  return typeof written === 'string' && Object.hasOwn(options, written) ? [] : [noneOf([...at, key], options)];
}

function shapeFaults(rule: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  const lists = LIST_KEYS.filter((key) => key in rule && !isStringList(rule[key]));
  return [
    ...lists.map((key) => noStringList([...at, key])),
    ...tokenFaults(rule, at),
    ...choiceFaults(rule, ['frontmatter', { forbidden: true }], at),
    ...choiceFaults(rule, ['unknownFields', UNKNOWN_FIELDS_STATES], at),
  ];
}

function payloadFaults(rule: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  if (rule.frontmatter !== 'forbidden') return [];
  const payload = Object.keys(PAYLOAD_KEYS).filter((key) => key in rule);
  if (payload.length === 0) return [];
  const wayOut = `forbids frontmatter and asks for it with ${payload.join(', ')}; keep one of the two`;
  return [seenAt('frontmatter', keyFault('CONFIG_FRONTMATTER_FORBIDDEN_WITH_PAYLOAD', at, wayOut))];
}

function fieldsFaults(rule: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  if (!('fields' in rule)) return [];
  const key = [...at, 'fields'];
  if (!isMapping(rule.fields)) return [noMap(key)];
  return Object.entries(rule.fields).flatMap(([address, constraint]) =>
    constraintFaults(constraint, [...key, address]),
  );
}

export function ruleFaults(rule: unknown, at: ConfigKey, moduleInstruction: unknown): readonly FrontmatterFault[] {
  if (!isMapping(rule)) return [noMap(at)];

  return [
    ...unrecognisedKeys(rule, RULE_KEYS, at),
    ...identityFaults(rule, at),
    ...selectorMissingFaults(rule, at),
    ...shapeFaults(rule, at),
    ...exclusionFaults(rule, at),
    ...payloadFaults(rule, at),
    ...fieldsFaults(rule, at),
    ...ruleInstructionFaults(rule, at),
    ...unusedInstructionFaults(rule, at, moduleInstruction),
  ];
}
