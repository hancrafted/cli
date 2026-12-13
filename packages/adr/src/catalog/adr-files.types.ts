import type { CatalogFile, Pack } from './catalog.types.ts';

export type Members = { kind: 'members'; files: readonly string[] } | { kind: 'broken'; reason: string };

export interface ListedAdr {
  readonly id: string;
  readonly pack: Pack;
  readonly files: readonly CatalogFile[];
}
