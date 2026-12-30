import type { CheckRun, CheckWorkshop, RepositoryCommit } from '@hancrafted/kernel';

export interface MemoryPreparation {
  readonly place: RepositoryCommit;
  readonly commands: readonly string[];
}

export interface MemoryCheckSeed {
  readonly problem?: (commands: readonly string[]) => string | undefined;
  readonly run?: (script: string, turn: 1 | 2) => Partial<CheckRun>;
}

export interface MemoryCheckWorkshop extends CheckWorkshop {
  preparations(): readonly MemoryPreparation[];
  scripts(): readonly string[];
  openPreparations(): number;
}
