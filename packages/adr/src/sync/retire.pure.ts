import type { RetirePolicy } from '../catalog/catalog.types.ts';

const ADR_FILE = /^([A-Z][A-Z0-9]*-\d{3}-[^.]+)(?:\.rules(?:\.test)?\.ts|\.md)$/;

export function retiredAdrFiles(listing: readonly string[], policy: RetirePolicy): string[] {
  const retired = new Set(policy.stems);
  return listing.filter((file) => {
    const stem = ADR_FILE.exec(file)?.[1];
    return stem !== undefined && retired.has(stem);
  });
}
