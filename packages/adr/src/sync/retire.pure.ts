import { ADR_FILE_STEM_RE } from '../catalog/adr-id.pure.ts';
import type { RetirePolicy } from '../catalog/catalog.types.ts';

export function retiredAdrFiles(listing: readonly string[], policy: RetirePolicy): string[] {
  const retired = new Set(policy.stems);
  return listing.filter((file) => {
    const stem = ADR_FILE_STEM_RE.exec(file)?.[1];
    return stem !== undefined && retired.has(stem);
  });
}
