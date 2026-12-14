import type { Recording } from './initial.types.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';
import { record } from './record.pure.ts';

function recordedOf(part: Part, { digest, trees }: Recording): Recorded | undefined {
  const entry = record(part, { do: 'create' }, { base: undefined, digest });
  if (entry === undefined || entry.policy === 'kept' || part.locator.kind !== 'skill') return entry;
  const tree = trees?.get(part.locator.name);
  return tree === undefined ? entry : { ...entry, tree };
}

export function initialManifest(recording: Recording): Manifest {
  const { parts, writer, labels } = recording;
  const recorded: [PartKey, Recorded][] = parts.flatMap((part) => {
    const entry = recordedOf(part, recording);
    return entry === undefined ? [] : [[part.key, entry]];
  });
  return { schema: 1, writer, parts: Object.fromEntries(recorded), ...(labels === undefined ? {} : { labels }) };
}
