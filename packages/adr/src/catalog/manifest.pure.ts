import type { Pack, PackManifest } from './catalog.types.ts';
import { isPackId, PACK_IDS } from './pack-ids.pure.ts';

export const MANIFEST_FILE = 'packs.json';

const ADR_ID = /^([A-Z][A-Z0-9]*)-\d{3}$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && item.length > 0);

function fail(message: string): never {
  throw new Error(`${MANIFEST_FILE}: ${message}`);
}

function parseDomains(raw: unknown): Record<string, string> {
  if (!isObject(raw) || !Object.values(raw).every((prefix) => typeof prefix === 'string' && prefix.length > 0)) {
    fail('"domains" must map each domain name to its ID prefix');
  }
  return raw as Record<string, string>;
}

function assertReserved(adrs: readonly string[], where: string, prefixes: ReadonlySet<string>): void {
  for (const adr of adrs) {
    const prefix = ADR_ID.exec(adr)?.[1];
    if (!prefix || !prefixes.has(prefix)) fail(`ADR "${adr}" in ${where} is not in a reserved domain`);
  }
}

function packId(raw: Record<string, unknown>): Pack['id'] {
  const { id, label, optional } = raw;
  if (typeof id !== 'string' || !isPackId(id)) fail(`every pack needs an "id" from ${PACK_IDS.join(', ')}`);
  if (typeof label !== 'string' || typeof optional !== 'boolean') fail(`pack "${id}" needs "label" and "optional"`);
  return id;
}

function parsePack(raw: unknown, prefixes: ReadonlySet<string>): Pack {
  if (!isObject(raw)) fail('every pack must be an object');
  const id = packId(raw);
  const { adrs } = raw;
  if (!isStringList(adrs) || adrs.length === 0) fail(`pack "${id}" needs a non-empty "adrs" list`);
  assertReserved(adrs, `pack "${id}"`, prefixes);
  return { id, label: raw.label as string, optional: raw.optional as boolean, adrs };
}

function assertUnique(values: readonly string[], what: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) fail(`${what} "${value}" is listed twice`);
    seen.add(value);
  }
}

function parsePacks(raw: unknown, prefixes: ReadonlySet<string>): Pack[] {
  if (!Array.isArray(raw) || raw.length === 0) fail('"packs" must be a non-empty list');
  const packs = raw.map((pack) => parsePack(pack, prefixes));
  assertUnique(
    packs.map((pack) => pack.id),
    'pack',
  );
  assertUnique(
    packs.flatMap((pack) => pack.adrs),
    'ADR',
  );
  return packs;
}

function parseProjectOwned(raw: unknown, packs: readonly Pack[], prefixes: ReadonlySet<string>): string[] {
  if (!isStringList(raw)) fail('"projectOwned" must be a list of ADR ids');
  assertReserved(raw, '"projectOwned"', prefixes);
  const shipped = new Set(packs.flatMap((pack) => pack.adrs));
  for (const id of raw) if (shipped.has(id)) fail(`ADR "${id}" is both shipped in a pack and "projectOwned"`);
  return raw;
}

export function parseManifest(raw: unknown): PackManifest {
  if (!isObject(raw)) fail('expected a JSON object');
  const domains = parseDomains(raw.domains);
  const prefixes = new Set(Object.values(domains));
  const packs = parsePacks(raw.packs, prefixes);
  if (!isStringList(raw.retired)) fail('"retired" must be a list of ADR stems');
  if (!isStringList(raw.supportingFiles)) fail('"supportingFiles" must be a list of paths');
  const projectOwned = parseProjectOwned(raw.projectOwned, packs, prefixes);
  return { domains, packs, retired: raw.retired, projectOwned, supportingFiles: raw.supportingFiles };
}

export type Selection = { kind: 'selected'; packs: readonly Pack[] } | { kind: 'unknown'; ids: readonly string[] };

export function selectPacks(manifest: PackManifest, chosen: readonly string[]): Selection {
  const unknown = chosen.filter((id) => !manifest.packs.some((pack) => pack.optional && pack.id === id));
  if (unknown.length > 0) return { kind: 'unknown', ids: [...new Set(unknown)] };
  return { kind: 'selected', packs: manifest.packs.filter((pack) => !pack.optional || chosen.includes(pack.id)) };
}

export function domainsOf(manifest: PackManifest, packs: readonly Pack[]): Record<string, string> {
  const used = new Set(packs.flatMap((pack) => pack.adrs.map((adr) => adr.split('-')[0])));
  return Object.fromEntries(Object.entries(manifest.domains).filter(([, prefix]) => used.has(prefix)));
}
