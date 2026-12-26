import type { TargetChange, TargetRead } from '../../../foundation/read-target.ts';
import type { PathRefusal } from '../../../response-contract/index.ts';
import type { EntrySource } from '../entry/entry.types.ts';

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
  readonly refused: readonly PathRefusal[];
}
