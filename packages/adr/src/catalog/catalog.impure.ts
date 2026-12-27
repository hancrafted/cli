import type { AssetId, Assets } from '@hancrafted/kernel';
import { ADRS_FOLDER, adrMembers, describeAdr, stemOf, unlistedFiles, unrecordedStems } from './adr-files.pure.ts';
import type { Catalog, CatalogAdr, CatalogFile, PackManifest } from './catalog.types.ts';
import { MANIFEST_FILE, parseManifest, releasedOnly } from './manifest.pure.ts';
import { PACKS_ROOT } from './pack-sources.pure.ts';

const packFile = (relative: string): AssetId => `${PACKS_ROOT}/${relative}` as AssetId;

const fileAt = (assets: Assets, relative: string): CatalogFile => ({
  path: relative,
  text: assets.text(packFile(relative)),
});

function readAdrs(assets: Assets, manifest: PackManifest, listing: readonly string[]): CatalogAdr[] {
  return manifest.packs.flatMap((pack) =>
    pack.adrs.map((id) => {
      const members = adrMembers(id, listing);
      if (members.kind === 'broken') throw new Error(`${PACKS_ROOT}: ${members.reason}`);
      const files = members.files.map((file) => fileAt(assets, `${ADRS_FOLDER}/${file}`));
      return describeAdr({ id, pack, files });
    }),
  );
}

function assertHistory(manifest: PackManifest, adrs: readonly CatalogAdr[], held: readonly CatalogAdr[]): void {
  const unrecorded = unrecordedStems(manifest.history, adrs);
  if (unrecorded.length > 0)
    throw new Error(`${MANIFEST_FILE}: "history" does not list the shipped ${unrecorded.join(', ')}`);
  const early = held.map((adr) => stemOf(adr.doc)).filter((stem) => manifest.history.includes(stem));
  if (early.length > 0) throw new Error(`${MANIFEST_FILE}: "history" lists the unreleased ${early.join(', ')}`);
}

export function readCatalog(assets: Assets, { unreleased = false }: { unreleased?: boolean } = {}): Catalog {
  const every = parseManifest(JSON.parse(assets.text(packFile(MANIFEST_FILE))));
  const folder = packFile(`${ADRS_FOLDER}/`);
  const listing = assets.list(folder).map((id) => id.slice(folder.length));
  const everyAdr = readAdrs(assets, every, listing);
  const unlisted = unlistedFiles(listing, everyAdr);
  if (unlisted.length > 0)
    throw new Error(`${PACKS_ROOT}/${ADRS_FOLDER} holds files no pack lists: ${unlisted.join(', ')}`);
  const released = releasedOnly(every);
  const isReleased = (adr: CatalogAdr): boolean => released.packs.some((pack) => pack.id === adr.pack);
  const shipped = everyAdr.filter(isReleased);
  assertHistory(
    every,
    shipped,
    everyAdr.filter((adr) => !isReleased(adr)),
  );
  const [manifest, adrs] = unreleased ? [every, everyAdr] : [released, shipped];
  const supportingFiles = manifest.supportingFiles.map((relative) => fileAt(assets, relative));
  const seededFiles = manifest.seededFiles.map((relative) => fileAt(assets, relative));
  return { manifest, adrs, supportingFiles, seededFiles };
}
