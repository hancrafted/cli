import type { HeadingPresence, HeadingPurpose } from '../../section.ts';
import type { BlockKind } from '../document/document.types.ts';

export interface HeadingRequirement {
  purpose: HeadingPurpose;
  level: number;
  pattern?: string;
  allowed?: readonly AllowedTitleRequirement[];
  presence?: HeadingPresence;
  minCount?: number;
  maxCount?: number;
  mayHold?: readonly BlockKind[];
  intent?: string;
  headings?: readonly HeadingRequirement[];
}

export interface AllowedTitleRequirement {
  value: string;
  intent?: string;
}

export interface EntryLocator {
  entry: readonly number[];
  under?: string;
}

export interface LevelTooDeepViolation {
  violation: 'BODY_STRUCTURE__LEVEL_TOO_DEEP';
  level: number;
  found: number;
  requirement: { maxLevel: number };
}

export interface HeadingUndefinedViolation {
  violation: 'BODY_STRUCTURE__HEADING_UNDEFINED';
  level: number;
  content: string;
  requirement: { unknownHeadings: 'forbidden' };
}

export interface BlockKindNotAllowedViolation extends EntryLocator {
  violation: 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED';
  content: string;
  kind: BlockKind;
  found: number;
  requirement: HeadingRequirement;
}

export interface HeadingEntryViolation extends EntryLocator {
  violation: 'BODY_STRUCTURE__HEADING_MISSING' | 'BODY_STRUCTURE__HEADING_OUT_OF_ORDER';
  requirement: HeadingRequirement;
}

export interface HeadingCountViolation extends EntryLocator {
  violation:
    | 'BODY_STRUCTURE__HEADING_REPEATED'
    | 'BODY_STRUCTURE__ENUMERATION_BELOW_MINIMUM'
    | 'BODY_STRUCTURE__ENUMERATION_ABOVE_MAXIMUM';
  found: number;
  requirement: HeadingRequirement;
}

export type BodyStructureViolation =
  | LevelTooDeepViolation
  | HeadingUndefinedViolation
  | HeadingEntryViolation
  | HeadingCountViolation
  | BlockKindNotAllowedViolation;
