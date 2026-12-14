import type { Manifest, Recorded } from './manifest.types.ts';
import type { Digest, PartKey } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { withTree } from './tree-record.pure.ts';

interface Next {
  readonly writer: string;
  readonly labels?: Digest;
  readonly trees?: ReadonlyMap<string, Digest | undefined>;
}

const skillNameOf = ({ part }: Entry): string | undefined =>
  part.locator.kind === 'skill' && 'text' in part.shipped ? part.locator.name : undefined;

function treed(entry: Entry, trees: Next['trees']): Recorded | undefined {
  const name = skillNameOf(entry);
  const refreshed = name !== undefined && trees?.has(name) === true && entry.decision.do !== 'conflict';
  return refreshed ? withTree(entry.recorded, trees?.get(name)) : entry.recorded;
}

export function nextManifest(entries: readonly Entry[], manifest: Manifest, { writer, labels, trees }: Next): Manifest {
  const parts = new Map<PartKey, Recorded>(Object.entries(manifest.parts) as [PartKey, Recorded][]);
  for (const entry of entries) {
    const recorded = treed(entry, trees);
    if (recorded === undefined) parts.delete(entry.part.key);
    else parts.set(entry.part.key, recorded);
  }
  return { schema: 1, writer, parts: Object.fromEntries(parts), ...(labels === undefined ? {} : { labels }) };
}
