export interface LockEntry {
  source: string;
  ref?: string;
  commit: string;
  sourceType: string;
  skillPath: string;
  computedHash: string;
}

export interface SkillsLock {
  version: 2;
  skills: Record<string, LockEntry>;
}

export interface CuratedSource {
  source: string;
  skills: string[];
}
