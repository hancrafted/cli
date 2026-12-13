import type { AssetId, Assets } from '@hancrafted/kernel';
import { ADRS_FOLDER, adrMembers, describeAdr, shippedAndRetired, unlistedFiles } from './adr-files.pure.ts';
import type { Catalog, CatalogAdr, PackManifest } from './catalog.types.ts';
import { MANIFEST_FILE, parseManifest } from './manifest.pure.ts';

const PACKS_ROOT = 'packages/adr/packs';

const packFile = (relative: string): AssetId => `${PACKS_ROOT}/${relative}` as AssetId;

function readAdrs(assets: Assets, manifest: PackManifest, listing: readonly string[]): CatalogAdr[] {
  return manifest.packs.flatMap((pack) =>
    pack.adrs.map((id) => {
      const members = adrMembers(id, listing);
      if (members.kind === 'broken') throw new Error(`${PACKS_ROOT}: ${members.reason}`);
      const markdown = assets.text(packFile(`${ADRS_FOLDER}/${members.files[0]}`));
      return describeAdr({ id, pack, members: members.files }, markdown);
    }),
  );
}

export function readCatalog(assets: Assets): Catalog {
  const manifest = parseManifest(JSON.parse(assets.text(packFile(MANIFEST_FILE))));
  const folder = packFile(`${ADRS_FOLDER}/`);
  const listing = assets.list(folder).map((id) => id.slice(folder.length));
  const adrs = readAdrs(assets, manifest, listing);
  const unlisted = unlistedFiles(listing, adrs);
  if (unlisted.length > 0)
    throw new Error(`${PACKS_ROOT}/${ADRS_FOLDER} holds files no pack lists: ${unlisted.join(', ')}`);
  const contradicting = shippedAndRetired(manifest.retired, adrs);
  if (contradicting.length > 0)
    throw new Error(`${MANIFEST_FILE}: shipped and retired at once: ${contradicting.join(', ')}`);
  const relatives = [...adrs.flatMap((adr) => adr.files), ...manifest.supportingFiles];
  const texts = new Map(relatives.map((relative) => [relative, assets.text(packFile(relative))]));
  return { manifest, adrs, texts };
}
