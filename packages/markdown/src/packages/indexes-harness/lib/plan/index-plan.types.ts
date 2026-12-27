import type { TargetChange, TargetRead } from '../../../foundation/read-target.ts';
import type { IndexRefusal } from '../../../response-contract/index.ts';
import type { EntrySource } from '../entry/entry.types.ts';
import type { RegionWrite } from '../region/region.types.ts';

export interface FolderMember extends Omit<EntrySource, 'frontmatter'> {
  readonly name: string;
}

export interface FolderQuestion {
  readonly folder: string;
  readonly named: readonly string[];
  readonly descriptionSource: string;
}

export interface FolderReading {
  readonly path: string;
  readonly current: TargetRead;
  readonly sources: readonly EntrySource[];
  readonly entryFields: readonly string[];
}

export interface IndexPlan {
  readonly files: readonly TargetChange[];
  readonly refused: readonly IndexRefusal[];
}

export interface FolderPlan extends IndexPlan {
  readonly folder: string;
  readonly reads: readonly string[];
}

export type IndexWrite =
  | Extract<RegionWrite, { readonly kind: 'replaced' }>
  | ({ readonly kind: 'refused' } & Readonly<IndexRefusal>);
