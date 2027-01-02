import type { FieldConstraints } from '../section/constraints.types.ts';

export type FrontmatterRequirements = NoFrontmatterRequirements | ConstrainingRequirements;

export interface NoFrontmatterRequirements {
  frontmatter: 'forbidden';
}

export interface ConstrainingRequirements {
  frontmatter?: never;
  fields: readonly FieldRequirement[];
  unknownFields?: 'allowed' | 'forbidden';
  crossField?: {
    exactlyOneOf?: readonly string[];
    anyOf?: readonly string[];
    allOf?: readonly string[];
  };
}

export type FieldRequirement = { field: string } & FieldConstraints;
