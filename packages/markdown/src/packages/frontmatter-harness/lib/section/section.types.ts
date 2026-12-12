import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';
import type { FieldAddress, FieldConstraints } from './constraints.types.ts';

export interface AssessConditions {
  stale: string;
}

export interface FrontmatterConfig {
  assess?: AssessConditions;

  rules: FrontmatterRule[];
}

export type FrontmatterRule = RuleCommon & Selector & RulePayload;

export interface RuleCommon {
  ruleId: string;

  intent: string;

  excludeFiles?: Selector[];
}

export type RulePayload = ConstrainingPayload | NoFrontmatterPayload;

export interface ConstrainingPayload {
  frontmatter?: never;

  fields?: Record<FieldAddress, FieldConstraints>;

  unknownKeys?: UnknownKeys;

  exactlyOneOf?: FieldAddress[];
  anyOf?: FieldAddress[];
  allOf?: FieldAddress[];

  assess?: AssessConditions;
}

export interface NoFrontmatterPayload {
  frontmatter: 'forbidden';
  fields?: never;
  unknownKeys?: never;
  exactlyOneOf?: never;
  anyOf?: never;
  allOf?: never;
  assess?: never;
}

export type UnknownKeys = 'allowed' | 'forbidden';
