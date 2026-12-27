import type { Catalog, Pack } from './catalog.types.ts';

function statusOf(pack: Pack): string {
  if (pack.unreleased === true) return 'unreleased, synced only where the pack sources are';
  return pack.optional ? 'optional' : 'required';
}

export function describePacks({ manifest, adrs }: Catalog): string[] {
  return manifest.packs.flatMap((pack) => [
    `${pack.id} (${statusOf(pack)}): ${pack.label}`,
    ...adrs.filter((adr) => adr.pack === pack.id).map((adr) => `  ${adr.id}  ${adr.title}`),
  ]);
}
