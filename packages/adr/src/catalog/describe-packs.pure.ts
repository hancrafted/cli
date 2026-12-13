import type { Catalog } from './catalog.types.ts';

export function describePacks({ manifest, adrs }: Catalog): string[] {
  return manifest.packs.flatMap((pack) => [
    `${pack.id} (${pack.optional ? 'optional' : 'required'}): ${pack.label}`,
    ...adrs.filter((adr) => adr.pack === pack.id).map((adr) => `  ${adr.id}  ${adr.title}`),
  ]);
}
