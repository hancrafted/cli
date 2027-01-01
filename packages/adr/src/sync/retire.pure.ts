import { ADR_FILE_STEM_RE, prefixOf, prefixOfFile } from '../catalog/adr-id.pure.ts';
import type { Pack, RetirePolicy } from '../catalog/catalog.types.ts';

export function retiredAdrFiles(listing: readonly string[], { stems, rules }: RetirePolicy): string[] {
  const isRetired = (stem: string, file: string): boolean =>
    stems.includes(stem) || (rules.includes(stem) && !file.endsWith('.md'));
  return listing.filter((file) => {
    const stem = ADR_FILE_STEM_RE.exec(file)?.[1];
    return stem !== undefined && isRetired(stem, file);
  });
}

export function packsOfFiles(packs: readonly Pack[], files: readonly string[]): string[] {
  const prefixes = new Set(files.map(prefixOfFile));
  return packs.filter((pack) => pack.adrs.some((adr) => prefixes.has(prefixOf(adr)))).map((pack) => pack.id);
}
