import type { FolderState } from './skill-folder.types.ts';

export interface LockedSkill {
  readonly hash: string | undefined;
  readonly synced: boolean;
}

export interface LockedSkills {
  readonly version1: boolean;
  readonly skills: ReadonlyMap<string, LockedSkill>;
}

export interface InstalledSkill {
  readonly state: FolderState;
  readonly written: FolderState;
  readonly synced: boolean;
  readonly agentEdited: boolean;
}

export type FolderStates = ReadonlyMap<string, InstalledSkill>;

export interface FolderConflict {
  readonly path: string;
  readonly replacedBy: 'pinned' | 'link';
}

export interface SkillInstall {
  readonly install: boolean;
  readonly restored: readonly string[];
  readonly pruned: readonly string[];
  readonly conflicts: readonly FolderConflict[];
}
