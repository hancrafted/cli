import { ADR_FILE_STEM_RE, prefixOf, prefixOfFile } from '../catalog/adr-id.pure.ts';
import type { Pack, RetirePolicy } from '../catalog/catalog.types.ts';

export function retiredAdrFiles(listing: readonly string[], policy: RetirePolicy): string[] {
  const retired = new Set(policy.stems);
  return listing.filter((file) => {
    const stem = ADR_FILE_STEM_RE.exec(file)?.[1];
    return stem !== undefined && retired.has(stem);
  });
}

export function packsOfFiles(packs: readonly Pack[], files: readonly string[]): string[] {
  const prefixes = new Set(files.map(prefixOfFile));
  return packs.filter((pack) => pack.adrs.some((adr) => prefixes.has(prefixOf(adr)))).map((pack) => pack.id);
}
