export type SkillFile = readonly [path: string, bytes: Uint8Array];

export type FolderState = 'missing' | 'tracked' | 'modified';

export type Sha256 = (data: Uint8Array) => string;

export interface Collation {
  readonly locale: string;
  readonly caseFirst: 'upper' | 'lower' | 'false';
}
