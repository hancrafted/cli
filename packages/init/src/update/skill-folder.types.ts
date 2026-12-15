export type SkillFile = readonly [path: string, bytes: Uint8Array];

export type FolderState = 'missing' | 'tracked' | 'modified' | 'unmigrated';

export type Sha256 = (data: Uint8Array) => string;
