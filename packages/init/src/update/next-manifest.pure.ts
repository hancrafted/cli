import type { LabelsRecord, Manifest, Recorded } from './manifest.types.ts';
import type { PartKey } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';

interface Next {
  readonly writer: string;
  readonly labels?: LabelsRecord;
}

export function nextManifest(entries: readonly Entry[], manifest: Manifest, { writer, labels }: Next): Manifest {
  const parts = new Map<PartKey, Recorded>(Object.entries(manifest.parts) as [PartKey, Recorded][]);
  for (const { part, recorded } of entries) {
    if (recorded === undefined) parts.delete(part.key);
    else parts.set(part.key, recorded);
  }
  return { schema: 1, writer, parts: Object.fromEntries(parts), ...(labels === undefined ? {} : { labels }) };
}
