import type { FolderPlan } from '../../../indexes-harness/lib/plan/index-plan.types.ts';
import type { CheckResult, IndexFinding } from '../../../response-contract/index.ts';

function findingOf({ folder, files, refused }: FolderPlan): readonly IndexFinding[] {
  if (refused.length > 0) return [{ folder, state: 'refused', refused }];
  return files
    .filter(({ before, after }) => before !== after)
    .map(({ before }) => ({ folder, state: before === undefined ? 'missing' : 'stale' }));
}

export function withIndexes<TViolation>(
  result: CheckResult<TViolation>,
  folders: readonly FolderPlan[],
  isInScope: (folder: FolderPlan) => boolean,
): CheckResult<TViolation> {
  const checked = folders.filter(isInScope);
  const indexes = checked.flatMap(findingOf);
  return {
    ...result,
    summary: { ...result.summary, checkedIndexes: checked.length, invalidIndexes: indexes.length },
    indexes,
    uncheckedIndexes: folders.filter((folder) => !checked.includes(folder)).map(({ folder }) => folder),
  };
}
