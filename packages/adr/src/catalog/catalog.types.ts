import type { PackId } from './pack-ids.types.ts';

export interface Pack {
  readonly id: PackId;
  readonly label: string;
  readonly optional: boolean;
  readonly unreleased?: true;
  readonly adrs: readonly string[];
  readonly lintRules: Readonly<Record<string, string>>;
}

export interface PackManifest {
  readonly domains: Readonly<Record<string, string>>;
  readonly packs: readonly Pack[];
  readonly history: readonly string[];
  readonly retiredRules: Readonly<Record<string, readonly string[]>>;
  readonly supportingFiles: readonly string[];
  readonly seededFiles: readonly string[];
}

export interface RetirePolicy {
  readonly stems: readonly string[];
  readonly rules: readonly string[];
}

export interface CatalogFile {
  readonly path: string;
  readonly text: string;
}

export interface CatalogAdr {
  readonly id: string;
  readonly title: string;
  readonly pack: PackId;
  readonly doc: string;
  readonly files: readonly CatalogFile[];
  readonly scoped: boolean;
}

export interface Catalog {
  readonly manifest: PackManifest;
  readonly adrs: readonly CatalogAdr[];
  readonly supportingFiles: readonly CatalogFile[];
  readonly seededFiles: readonly CatalogFile[];
}
