import type { Catalog, Pack } from './catalog.types.ts';

function statusOf(pack: Pack): string {
  const choice = pack.optional ? 'optional' : 'required';
  return pack.unreleased === true ? `${choice}, unreleased` : choice;
}

export function describePacks({ manifest, adrs }: Catalog): string[] {
  return manifest.packs.flatMap((pack) => [
    `${pack.id} (${statusOf(pack)}): ${pack.label}`,
    ...adrs.filter((adr) => adr.pack === pack.id).map((adr) => `  ${adr.id}  ${adr.title}`),
  ]);
}
