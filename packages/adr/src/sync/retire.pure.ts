import type { RetirePolicy } from '../catalog/catalog.types.ts';

const ADR_FILE = /^(([A-Z][A-Z0-9]*)-\d{3})-([^.]+)(?:\.rules(?:\.test)?\.ts|\.md)$/;

export function retiredAdrFiles(listing: readonly string[], policy: RetirePolicy): string[] {
  const keep = new Set(policy.keep);
  const reserved = new Set(policy.reservedPrefixes);
  const legacy = new Set(policy.legacy);
  const owned = new Set(policy.projectOwned);
  return listing.filter((file) => {
    const match = ADR_FILE.exec(file);
    if (!match) return false;
    const [, id, prefix, slug] = match;
    const stem = `${id}-${slug}`;
    if (owned.has(id)) return false;
    return legacy.has(stem) || (reserved.has(prefix) && !keep.has(stem));
  });
}
