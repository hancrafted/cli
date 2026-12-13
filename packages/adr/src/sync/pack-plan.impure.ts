import type { Assets } from '@hancrafted/kernel';
import { readCatalog } from '../catalog/catalog.impure.ts';
import type { CatalogAdr, Pack } from '../catalog/catalog.types.ts';
import { selectPacks } from '../catalog/manifest.pure.ts';
import { desire } from './desire.pure.ts';
import type { Desired } from './sync.types.ts';

export interface PackPlan {
  readonly optional: readonly Pack[];
  readonly selected: readonly Pack[];
  readonly adrs: readonly CatalogAdr[];
  readonly desired: Desired;
}

export function planPacks(assets: Assets, chosen: readonly string[]): PackPlan {
  const catalog = readCatalog(assets);
  const selection = selectPacks(catalog.manifest, chosen);
  if (selection.kind === 'unknown') {
    throw new Error(`unknown optional ADR pack ${selection.ids.map((id) => `"${id}"`).join(', ')}`);
  }
  const ids = new Set(selection.packs.map((pack) => pack.id));
  return {
    optional: catalog.manifest.packs.filter((pack) => pack.optional),
    selected: selection.packs,
    adrs: catalog.adrs.filter((adr) => ids.has(adr.pack)),
    desired: desire(catalog, selection.packs),
  };
}
