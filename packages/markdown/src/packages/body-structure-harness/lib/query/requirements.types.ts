import type { UndefinedHeadings } from '../../section.ts';
import type { HeadingRequirement } from '../check/violation.types.ts';

export interface BodyStructureRequirements {
  types?: readonly string[];
  maxLevel?: number;
  undefinedHeadings?: UndefinedHeadings;
  headings?: readonly HeadingRequirement[];
}
