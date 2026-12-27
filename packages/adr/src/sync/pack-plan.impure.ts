import type { Assets } from '@hancrafted/kernel';
import { readCatalog } from '../catalog/catalog.impure.ts';
import { badPackMessages, selectPacks } from '../catalog/manifest.pure.ts';
import { desire } from './desire.pure.ts';
import type { PackPlan } from './sync.types.ts';

export function planPacks(
  assets: Assets,
  chosen: readonly string[],
  { unreleased = false }: { unreleased?: boolean } = {},
): PackPlan {
  const catalog = readCatalog(assets, { unreleased });
  const selection = selectPacks(catalog.manifest, chosen);
  if (selection.kind === 'unknown') {
    throw new Error(badPackMessages(catalog.manifest, selection).join('; '));
  }
  const ids = new Set(selection.packs.map((pack) => pack.id));
  return {
    optional: catalog.manifest.packs.filter((pack) => pack.optional && pack.unreleased !== true),
    selected: selection.packs,
    adrs: catalog.adrs.filter((adr) => ids.has(adr.pack)),
    desired: desire(catalog, selection.packs),
  };
}
