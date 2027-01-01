import { prefixOf } from './adr-id.pure.ts';
import type { Pack, PackManifest } from './catalog.types.ts';
import { isRecord, isStringList } from './guards.pure.ts';
import type { Selection } from './manifest.types.ts';
import { isPackId, PACK_IDS } from './pack-ids.pure.ts';

export const MANIFEST_FILE = 'packs.json';

function fail(message: string): never {
  throw new Error(`${MANIFEST_FILE}: ${message}`);
}

function parseDomains(raw: unknown): Record<string, string> {
  const named = isRecord(raw)
    ? Object.entries(raw).flatMap(([name, prefix]) =>
        typeof prefix === 'string' && prefix.length > 0 ? [[name, prefix] as const] : [],
      )
    : [];
  if (!isRecord(raw) || named.length !== Object.keys(raw).length) {
    fail('"domains" must map each domain name to its ID prefix');
  }
  return Object.fromEntries(named);
}

function assertReserved(adrs: readonly string[], where: string, prefixes: ReadonlySet<string>): void {
  for (const adr of adrs) {
    const prefix = prefixOf(adr);
    if (!prefix || !prefixes.has(prefix)) fail(`ADR "${adr}" in ${where} is not in a reserved domain`);
  }
}

function unreleasedMark(id: string, unreleased: unknown): Pick<Pack, 'unreleased'> {
  if (unreleased === undefined) return {};
  if (unreleased !== true) fail(`pack "${id}" sets "unreleased" to a value other than true`);
  return { unreleased };
}

function packHeader(raw: Record<string, unknown>): Omit<Pack, 'adrs' | 'lintRules'> {
  const { id, label, optional, unreleased } = raw;
  if (typeof id !== 'string' || !isPackId(id)) fail(`every pack needs an "id" from ${PACK_IDS.join(', ')}`);
  if (typeof label !== 'string' || typeof optional !== 'boolean') fail(`pack "${id}" needs "label" and "optional"`);
  return { id, label, optional, ...unreleasedMark(id, unreleased) };
}

function parseLintRules(raw: unknown, adrs: readonly string[], id: string): Pack['lintRules'] {
  const named = isRecord(raw)
    ? Object.entries(raw).flatMap(([rule, adr]) =>
        typeof adr === 'string' && adrs.includes(adr) ? [[rule, adr] as const] : [],
      )
    : [];
  if (!isRecord(raw) || named.length !== Object.keys(raw).length) {
    fail(`pack "${id}" needs "lintRules" to map each rule name to an ADR of the pack`);
  }
  return Object.fromEntries(named);
}

function parsePack(raw: unknown, prefixes: ReadonlySet<string>): Pack {
  if (!isRecord(raw)) fail('every pack must be an object');
  const header = packHeader(raw);
  const { adrs, lintRules } = raw;
  if (!isStringList(adrs) || adrs.length === 0) fail(`pack "${header.id}" needs a non-empty "adrs" list`);
  assertReserved(adrs, `pack "${header.id}"`, prefixes);
  return { ...header, adrs, lintRules: parseLintRules(lintRules ?? {}, adrs, header.id) };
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

function optionalList(raw: Record<string, unknown>, key: string, what: string): readonly string[] {
  const list = raw[key] ?? [];
  if (!isStringList(list)) fail(`"${key}" must be a list of ${what}`);
  return list;
}

function parseRetired(raw: unknown): PackManifest['retiredRules'] {
  const named = isRecord(raw)
    ? Object.entries(raw).flatMap(([file, digests]) =>
        isStringList(digests) && digests.length > 0 ? [[file, digests] as const] : [],
      )
    : [];
  if (!isRecord(raw) || named.length !== Object.keys(raw).length) {
    fail('"retiredRules" must map each retired file to the sha256 digests of its shipped texts');
  }
  return Object.fromEntries(named);
}

export function parseManifest(raw: unknown): PackManifest {
  if (!isRecord(raw)) fail('expected a JSON object');
  const domains = parseDomains(raw.domains);
  const prefixes = new Set(Object.values(domains));
  const packs = parsePacks(raw.packs, prefixes);
  if (!isStringList(raw.history)) fail('"history" must list every ADR stem the packs have shipped');
  assertUnique(raw.history, 'history stem');
  if (!isStringList(raw.supportingFiles)) fail('"supportingFiles" must be a list of paths');
  const seededFiles = optionalList(raw, 'seededFiles', 'paths');
  return {
    domains,
    packs,
    history: raw.history,
    retiredRules: parseRetired(raw.retiredRules ?? {}),
    supportingFiles: raw.supportingFiles,
    seededFiles,
  };
}

export function releasedOnly(manifest: PackManifest): PackManifest {
  const packs = manifest.packs.filter((pack) => pack.unreleased !== true);
  const released = domainsOf(manifest, packs);
  const held = domainsOf(
    manifest,
    manifest.packs.filter((pack) => pack.unreleased === true),
  );
  const domains = Object.fromEntries(
    Object.entries(manifest.domains).filter(([name]) => !Object.hasOwn(held, name) || Object.hasOwn(released, name)),
  );
  return { ...manifest, packs, domains };
}

export function selectPacks(manifest: PackManifest, chosen: readonly string[]): Selection {
  const rejected = chosen.filter((id) => !manifest.packs.some((pack) => pack.optional && pack.id === id));
  if (rejected.length === 0) {
    return { kind: 'selected', packs: manifest.packs.filter((pack) => !pack.optional || chosen.includes(pack.id)) };
  }
  const requiredIds = new Set<string>(manifest.packs.filter((pack) => !pack.optional).map((pack) => pack.id));
  const unique = [...new Set(rejected)];
  return {
    kind: 'unknown',
    ids: unique.filter((id) => !requiredIds.has(id)),
    required: unique.filter((id) => requiredIds.has(id)),
  };
}

export function badPackMessages(manifest: PackManifest, selection: Extract<Selection, { kind: 'unknown' }>): string[] {
  const optional = manifest.packs.filter((pack) => pack.optional).map((pack) => pack.id);
  const quoted = (ids: readonly string[]): string => ids.map((id) => `"${id}"`).join(', ');
  return [
    ...(selection.ids.length === 0
      ? []
      : [`unknown optional ADR pack ${quoted(selection.ids)} (optional packs: ${optional.join(', ')})`]),
    ...selection.required.map(
      (id) =>
        `"${id}" is a required ADR pack, which is always synced; name only optional packs (${optional.join(', ')})`,
    ),
  ];
}

export function domainsOf(manifest: PackManifest, packs: readonly Pack[]): Record<string, string> {
  const used = new Set(packs.flatMap((pack) => pack.adrs.map(prefixOf)));
  return Object.fromEntries(Object.entries(manifest.domains).filter(([, prefix]) => used.has(prefix)));
}
