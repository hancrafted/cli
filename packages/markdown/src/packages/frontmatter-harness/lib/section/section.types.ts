import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';
import type { FieldAddress, FieldConstraints } from './constraints.types.ts';

export interface FrontmatterConfig {
  staleInstruction?: string;

  rules: FrontmatterRule[];
}

export type FrontmatterRule = RuleCommon & Selector & RulePayload;

export interface RuleCommon {
  ruleId: string;

  intent: string;

  exclude?: Selector[];
}

export type RulePayload = ConstrainingPayload | NoFrontmatterPayload;

export interface ConstrainingPayload {
  frontmatter?: never;

  fields?: Record<FieldAddress, FieldConstraints>;

  unknownFields?: UnknownFields;

  exactlyOneOf?: FieldAddress[];
  anyOf?: FieldAddress[];
  allOf?: FieldAddress[];

  staleInstruction?: string;
}

export interface NoFrontmatterPayload {
  frontmatter: 'forbidden';
  fields?: never;
  unknownFields?: never;
  exactlyOneOf?: never;
  anyOf?: never;
  allOf?: never;
  staleInstruction?: never;
}

export type UnknownFields = 'allowed' | 'forbidden';
