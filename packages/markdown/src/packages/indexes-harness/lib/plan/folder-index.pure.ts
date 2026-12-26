import type { TargetRead } from '../../../foundation/read-target.ts';
import type { IndexRefusal } from '../../../response-contract/index.ts';
import { indexEntry } from '../entry/index-entry.pure.ts';
import { newIndex, withRegion } from '../region/marked-region.pure.ts';
import type { FolderReading, IndexPlan, IndexWrite } from './index-plan.types.ts';

function written(path: string, current: TargetRead, entries: readonly string[]): IndexWrite {
  if (current.kind === 'refused') return current;
  if (current.kind === 'absent') return { kind: 'replaced', text: newIndex(entries) };
  const region = withRegion(current.text, entries);
  return region.kind === 'refused' ? { ...region, path } : region;
}

export function folderIndex({ path, current, sources, entryFields }: FolderReading): IndexPlan {
  const outcomes = sources.map((source) => indexEntry(source, entryFields));
  const lines = outcomes.flatMap((outcome) => (outcome.kind === 'entry' ? [outcome.line] : []));
  const region = written(path, current, lines);

  const refused: readonly IndexRefusal[] = [
    ...(region.kind === 'refused' ? [{ path: region.path, refusal: region.refusal }] : []),
    ...outcomes.flatMap((outcome) => (outcome.kind === 'refused' ? outcome.refusals : [])),
  ];
  if (region.kind === 'refused' || refused.length > 0) return { files: [], refused };
  const before = current.kind === 'text' ? current.text : undefined;
  return { files: [{ path, before, after: region.text }], refused };
}
