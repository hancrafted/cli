import type { TargetRead } from '../../../foundation/read-target.ts';
import type { PathRefusal } from '../../../response-contract/index.ts';
import { indexEntry } from '../entry/index-entry.pure.ts';
import { newIndex, withRegion } from '../region/marked-region.pure.ts';
import type { RegionWrite } from '../region/region.types.ts';
import type { FolderReading, IndexPlan } from './index-plan.types.ts';

function written(current: TargetRead, entries: readonly string[]): RegionWrite {
  if (current.kind === 'refused') return current;
  if (current.kind === 'absent') return { kind: 'replaced', text: newIndex(entries) };
  return withRegion(current.text, entries);
}

export function folderIndex({ path, current, sources, entryFields }: FolderReading): IndexPlan {
  const outcomes = sources.map((source) => ({ path: source.path, outcome: indexEntry(source, entryFields) }));
  const lines = outcomes.flatMap(({ outcome }) => (outcome.kind === 'entry' ? [outcome.line] : []));
  const region = written(current, lines);

  const refused: readonly PathRefusal[] = [
    ...(region.kind === 'refused' ? [{ path, cause: region.cause }] : []),
    ...outcomes.flatMap(({ path: source, outcome }) =>
      outcome.kind === 'refused' ? outcome.causes.map((cause) => ({ path: source, cause })) : [],
    ),
  ];
  if (region.kind === 'refused' || refused.length > 0) return { files: [], refused };
  const before = current.kind === 'text' ? current.text : undefined;
  return { files: [{ path, before, after: region.text }], refused };
}
