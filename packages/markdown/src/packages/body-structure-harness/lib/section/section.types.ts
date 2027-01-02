import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';
import type { BlockKind } from '../document/document.types.ts';

export interface BodyStructureConfig {
  rules: readonly BodyStructureRule[];
}

export interface BodyStructureRule extends Selector {
  ruleId: string;
  intent: string;
  documentTypes?: readonly string[];
  exclude?: readonly Selector[];
  maxLevel?: number;
  unknownHeadings?: UnknownHeadings;
  headings?: readonly HeadingEntry[];
}

export type UnknownHeadings = 'allowed' | 'forbidden';

export interface AllowedTitle {
  value: string;
  intent?: string;
}

export type HeadingPurpose = 'heading' | 'enumeration';

export type HeadingPresence = 'required' | 'optional';

export interface HeadingEntry {
  purpose: HeadingPurpose;
  level: number;
  pattern?: string;
  allowed?: readonly AllowedTitle[];
  presence?: HeadingPresence;
  minCount?: number;
  maxCount?: number;
  mayHold?: readonly BlockKind[];
  intent?: string;
  headings?: readonly HeadingEntry[];
}
