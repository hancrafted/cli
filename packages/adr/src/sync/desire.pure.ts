import { stemOf } from '../catalog/adr-files.pure.ts';
import { domainsOf } from '../catalog/manifest.pure.ts';
import type { Catalog, Pack } from '../catalog/catalog.types.ts';
import type { Desired } from './sync.types.ts';

const ARCHGATE_FOLDER = '.archgate';
export const ADRS_TARGET = `${ARCHGATE_FOLDER}/adrs`;
export const CONFIG_PATH = `${ARCHGATE_FOLDER}/config.json`;
export const RULES_FOLDER = '.claude/rules';

export const linkPathOf = (doc: string): string => `${RULES_FOLDER}/${doc.toLowerCase()}`;

export function desire(catalog: Catalog, packs: readonly Pack[]): Desired {
  const chosen = new Set(packs.map((pack) => pack.id));
  const adrs = catalog.adrs.filter((adr) => chosen.has(adr.pack));
  const relatives = [...adrs.flatMap((adr) => adr.files), ...catalog.manifest.supportingFiles];
  return {
    files: relatives.map((relative) => ({
      path: `${ARCHGATE_FOLDER}/${relative}`,
      text: catalog.texts.get(relative) as string,
    })),
    domains: domainsOf(catalog.manifest, packs),
    links: adrs
      .filter((adr) => adr.scoped)
      .map((adr) => ({
        path: linkPathOf(adr.doc),
        target: `../../${ADRS_TARGET}/${adr.doc}`,
        adr: `${ADRS_TARGET}/${adr.doc}`,
      })),
    unscopedLinks: adrs.filter((adr) => !adr.scoped).map((adr) => linkPathOf(adr.doc)),
    retire: {
      keep: catalog.adrs.map((adr) => stemOf(adr.doc)),
      reservedPrefixes: Object.values(catalog.manifest.domains),
      legacy: catalog.manifest.retired,
      projectOwned: catalog.manifest.projectOwned,
    },
  };
}
