import type { AbsolutePath, FsRead, Ports } from '@hancrafted/kernel';

import type { VerifySettings } from '../plan/plan.types.ts';

export type ReadAt = (path: string) => Promise<FsRead>;

export interface ProjectSettings {
  readonly verify: VerifySettings;
  readonly baseBranch: string | undefined;
  readonly documentFiles: readonly string[];
}

export type SettingsAnswer =
  | { readonly kind: 'resolved'; readonly value: ProjectSettings }
  | { readonly kind: 'refused'; readonly lines: readonly string[] };

export type ReadSettings = (readAt?: ReadAt) => Promise<SettingsAnswer>;

export interface ConfigCall {
  readonly ports: Pick<Ports, 'proc' | 'machine'>;
  readonly cwd: AbsolutePath;
  readonly readSettings: ReadSettings;
}
