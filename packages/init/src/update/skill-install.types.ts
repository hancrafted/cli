import type { FolderState } from './skill-folder.types.ts';

export interface SkillInstall {
  readonly install: boolean;
  readonly pruned: readonly string[];
  readonly conflicts: readonly string[];
}

export type FolderStates = ReadonlyMap<string, FolderState>;
