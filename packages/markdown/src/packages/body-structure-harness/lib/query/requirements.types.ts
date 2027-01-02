import type { UnknownHeadings } from '../../section.ts';
import type { HeadingRequirement } from '../check/violation.types.ts';

export interface BodyStructureRequirements {
  documentTypes?: readonly string[];
  maxLevel?: number;
  unknownHeadings?: UnknownHeadings;
  headings?: readonly HeadingRequirement[];
}
