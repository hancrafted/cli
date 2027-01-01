import { retiredStems, stemOf } from '../catalog/adr-files.pure.ts';
import type { Catalog, CatalogFile, Pack } from '../catalog/catalog.types.ts';
import { domainsOf } from '../catalog/manifest.pure.ts';
import type { Desired, DesiredFile } from './sync.types.ts';

export const ARCHGATE_FOLDER = '.archgate';
export const ADRS_TARGET = `${ARCHGATE_FOLDER}/adrs`;
export const CONFIG_PATH = `${ARCHGATE_FOLDER}/config.json`;
export const RULES_FOLDER = '.claude/rules';

export const linkPathOf = (doc: string): string => `${RULES_FOLDER}/${doc.toLowerCase()}`;
const linkTargetOf = (doc: string): string => `../../${ADRS_TARGET}/${doc}`;

function unrecordedStems({ manifest, adrs }: Catalog): string[] {
  return adrs.map((adr) => stemOf(adr.doc)).filter((stem) => !manifest.history.includes(stem));
}

export function desire(catalog: Catalog, packs: readonly Pack[]): Desired {
  const chosen = new Set(packs.map((pack) => pack.id));
  const adrs = catalog.adrs.filter((adr) => chosen.has(adr.pack));
  const inArchgate = ({ path, text }: CatalogFile): DesiredFile => ({ path: `${ARCHGATE_FOLDER}/${path}`, text });
  const domains = domainsOf(catalog.manifest, packs);
  return {
    files: [...adrs.flatMap((adr) => adr.files), ...catalog.supportingFiles].map(inArchgate),
    seeds: catalog.seededFiles.map(inArchgate),
    domains,
    droppedDomains: Object.keys(catalog.manifest.domains).filter((name) => !Object.hasOwn(domains, name)),
    links: adrs
      .filter((adr) => adr.scoped)
      .map((adr) => ({ path: linkPathOf(adr.doc), target: linkTargetOf(adr.doc) })),
    unscopedLinks: adrs.filter((adr) => !adr.scoped).map((adr) => linkPathOf(adr.doc)),
    retire: {
      stems: retiredStems([...catalog.manifest.history, ...unrecordedStems(catalog)], adrs),
      rules: Object.keys(catalog.manifest.retiredRules),
    },
  };
}
