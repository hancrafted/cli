import type { PackId } from './pack-ids.types.ts';

export interface Pack {
  readonly id: PackId;
  readonly label: string;
  readonly optional: boolean;
  readonly adrs: readonly string[];
}

export interface PackManifest {
  readonly domains: Readonly<Record<string, string>>;
  readonly packs: readonly Pack[];
  readonly history: readonly string[];
  readonly supportingFiles: readonly string[];
}

export interface RetirePolicy {
  readonly stems: readonly string[];
}

export interface CatalogAdr {
  readonly id: string;
  readonly title: string;
  readonly pack: PackId;
  readonly doc: string;
  readonly files: readonly string[];
  readonly scoped: boolean;
}

export interface Catalog {
  readonly manifest: PackManifest;
  readonly adrs: readonly CatalogAdr[];
  readonly texts: ReadonlyMap<string, string>;
}
