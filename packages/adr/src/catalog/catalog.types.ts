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
  readonly retired: readonly string[];
  readonly projectOwned: readonly string[];
  readonly supportingFiles: readonly string[];
}

export interface RetirePolicy {
  readonly keep: readonly string[];
  readonly reservedPrefixes: readonly string[];
  readonly legacy: readonly string[];
  readonly projectOwned: readonly string[];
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
