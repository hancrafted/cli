import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import {
  exclusionFaults,
  invalidValue,
  isStringList,
  selectorMissingFaults,
  tokenFaults,
  unrecognisedKeys,
} from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { FrontmatterRule, NoFrontmatterPayload, UnknownKeys } from '../../section.ts';
import { assessBlockFaults, unfireableAssessFaults } from './assess-faults.pure.ts';
import { constraintFaults } from './constraint-faults.pure.ts';
import type { FrontmatterFault } from './fault.types.ts';

const RULE_KEYS: Record<keyof FrontmatterRule, true> = {
  ruleId: true,
  folders: true,
  fileNames: true,
  excludeFiles: true,
  intent: true,
  frontmatter: true,
  fields: true,
  unknownKeys: true,
  exactlyOneOf: true,
  anyOf: true,
  allOf: true,
  assess: true,
};

const PAYLOAD_KEYS: Record<Exclude<keyof NoFrontmatterPayload, 'frontmatter'>, true> = {
  fields: true,
  unknownKeys: true,
  exactlyOneOf: true,
  anyOf: true,
  allOf: true,
  assess: true,
};

const LIST_KEYS: readonly string[] = ['folders', 'fileNames', 'exactlyOneOf', 'anyOf', 'allOf'];

const UNKNOWN_KEYS_STATES: Record<UnknownKeys, true> = { allowed: true, forbidden: true };

function identityFaults(rule: Record<string, unknown>, at: string): readonly FrontmatterFault[] {
  const faults: FrontmatterFault[] = [];
  if (typeof rule.ruleId !== 'string' || rule.ruleId === '') faults.push(invalidValue(`${at}.ruleId`));
  if (!('intent' in rule)) faults.push({ code: 'CONFIG_MISSING_RULE_INTENT', location: at });
  return [...faults, ...intentFaults(rule, at)];
}

function misnamesUnknownKeys(rule: Record<string, unknown>): boolean {
  if (!('unknownKeys' in rule)) return false;
  const written = rule.unknownKeys;
  return typeof written !== 'string' || !Object.hasOwn(UNKNOWN_KEYS_STATES, written);
}

function shapeFaults(rule: Record<string, unknown>, at: string): readonly FrontmatterFault[] {
  const lists = LIST_KEYS.filter((key) => key in rule && !isStringList(rule[key])).map((key) =>
    invalidValue(`${at}.${key}`),
  );
  const frontmatter =
    'frontmatter' in rule && rule.frontmatter !== 'forbidden' ? [invalidValue(`${at}.frontmatter`)] : [];
  const unknownKeys = misnamesUnknownKeys(rule) ? [invalidValue(`${at}.unknownKeys`)] : [];
  return [...lists, ...tokenFaults(rule, at), ...frontmatter, ...unknownKeys];
}

function payloadFaults(rule: Record<string, unknown>, at: string): readonly FrontmatterFault[] {
  if (rule.frontmatter !== 'forbidden') return [];
  if (!Object.keys(PAYLOAD_KEYS).some((key) => key in rule)) return [];
  return [{ code: 'CONFIG_FRONTMATTER_FORBIDDEN_WITH_PAYLOAD', location: at }];
}

function fieldsFaults(rule: Record<string, unknown>, at: string): readonly FrontmatterFault[] {
  if (!('fields' in rule)) return [];
  if (!isMapping(rule.fields)) return [invalidValue(`${at}.fields`)];
  return Object.entries(rule.fields).flatMap(([address, constraint]) =>
    constraintFaults(constraint, `${at}.fields.${address}`),
  );
}

export function ruleFaults(rule: unknown, at: string, moduleAssess: unknown): readonly FrontmatterFault[] {
  if (!isMapping(rule)) return [invalidValue(at)];

  return [
    ...unrecognisedKeys(rule, RULE_KEYS, at),
    ...identityFaults(rule, at),
    ...selectorMissingFaults(rule, at),
    ...shapeFaults(rule, at),
    ...exclusionFaults(rule, at),
    ...payloadFaults(rule, at),
    ...fieldsFaults(rule, at),
    ...assessBlockFaults(rule.assess, `${at}.assess`),
    ...unfireableAssessFaults(rule, at, moduleAssess),
  ];
}
