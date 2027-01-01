import type { AssetId, Assets } from '@hancrafted/kernel';

import { ADRS_FOLDER, adrMembers, describeAdr, stemOf, unlistedFiles, unrecordedStems } from './adr-files.pure.ts';
import { ADR_FILE_STEM_RE } from './adr-id.pure.ts';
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

const unreleasedAdrs = ({ packs }: PackManifest): string[] =>
  packs.filter((pack) => pack.unreleased === true).flatMap((pack) => pack.adrs);

const isOneOf = (ids: readonly string[], file: string): boolean => ids.some((id) => file.startsWith(`${id}-`));

const manifestIn = (assets: Assets): PackManifest => parseManifest(JSON.parse(assets.text(packFile(MANIFEST_FILE))));

export function releasedAssets(assets: Assets): Assets {
  const folder = packFile(`${ADRS_FOLDER}/`);
  const held = unreleasedAdrs(manifestIn(assets)).map((id) => `${folder}${id}`);
  return { text: (id) => assets.text(id), list: (prefix) => assets.list(prefix).filter((id) => !isOneOf(held, id)) };
}

function assertHistory(manifest: PackManifest, adrs: readonly CatalogAdr[]): void {
  const unreleased = unreleasedAdrs(manifest);
  const held = adrs.filter((adr) => unreleased.includes(adr.id));
  const unrecorded = unrecordedStems(
    manifest.history,
    adrs.filter((adr) => !held.includes(adr)),
  );
  if (unrecorded.length > 0)
    throw new Error(`${MANIFEST_FILE}: "history" does not list the shipped ${unrecorded.join(', ')}`);
  const early = held.map((adr) => stemOf(adr.doc)).filter((stem) => manifest.history.includes(stem));
  if (early.length > 0) throw new Error(`${MANIFEST_FILE}: "history" lists the unreleased ${early.join(', ')}`);
}

const isShippedStem = ({ history }: PackManifest, file: string): boolean =>
  history.includes(ADR_FILE_STEM_RE.exec(file)?.[1] ?? '');

function assertRetiredRules(manifest: PackManifest, listing: readonly string[]): void {
  const retired = Object.keys(manifest.retiredRules);
  const foreign = retired.filter((file) => file.endsWith('.md') || !isShippedStem(manifest, file));
  if (foreign.length > 0)
    throw new Error(
      `${MANIFEST_FILE}: "retiredRules" lists ${foreign.join(', ')}, which no pack has shipped as a rule`,
    );
  const shipped = retired.filter((file) => listing.includes(file));
  if (shipped.length > 0)
    throw new Error(`${MANIFEST_FILE}: "retiredRules" lists the shipped file ${shipped.join(', ')}`);
}

export function readCatalog(assets: Assets): Catalog {
  const every = manifestIn(assets);
  const folder = packFile(`${ADRS_FOLDER}/`);
  const listing = assets.list(folder).map((id) => id.slice(folder.length));
  const unreleased = unreleasedAdrs(every);
  const manifest = listing.some((file) => isOneOf(unreleased, file)) ? every : releasedOnly(every);
  const adrs = readAdrs(assets, manifest, listing);
  const unlisted = unlistedFiles(listing, adrs);
  if (unlisted.length > 0)
    throw new Error(`${PACKS_ROOT}/${ADRS_FOLDER} holds files no pack lists: ${unlisted.join(', ')}`);
  assertHistory(manifest, adrs);
  assertRetiredRules(manifest, listing);
  const supportingFiles = manifest.supportingFiles.map((relative) => fileAt(assets, relative));
  const seededFiles = manifest.seededFiles.map((relative) => fileAt(assets, relative));
  return { manifest, adrs, supportingFiles, seededFiles };
}
