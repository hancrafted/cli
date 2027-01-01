import { ADR_FILE_STEM_RE } from '../catalog/adr-id.pure.ts';
import type { RetirePolicy } from '../catalog/catalog.types.ts';

export function retiredAdrFiles(listing: readonly string[], { stems, rules }: RetirePolicy): string[] {
  const isRetired = (stem: string, file: string): boolean =>
    stems.includes(stem) || (rules.includes(stem) && !file.endsWith('.md'));
  return listing.filter((file) => {
    const stem = ADR_FILE_STEM_RE.exec(file)?.[1];
    return stem !== undefined && isRetired(stem, file);
  });
}
