import type { Recording } from './initial.types.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { PartKey } from './part.types.ts';
import { record } from './record.pure.ts';

export function initialManifest({ parts, writer, labels, digest }: Recording): Manifest {
  const recorded: [PartKey, Recorded][] = parts.flatMap((part) => {
    const entry = record(part, { do: 'create' }, { base: undefined, digest });
    return entry === undefined ? [] : [[part.key, entry]];
  });
  return { schema: 1, writer, parts: Object.fromEntries(recorded), ...(labels === undefined ? {} : { labels }) };
}
