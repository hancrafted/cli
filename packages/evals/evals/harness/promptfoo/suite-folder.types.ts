import type { AbsolutePath } from '@hancrafted/kernel';

export interface SuitePlaces {
  readonly repo: AbsolutePath;
  readonly suiteFolders: readonly string[];
}
