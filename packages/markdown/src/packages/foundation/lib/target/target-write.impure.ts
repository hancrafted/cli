import type { IndexRefusal } from '../../../response-contract/index.ts';
import { hostPathOf } from '../platform/node-host.impure.ts';
import { removeHostFile, renameHostFile, stageHostSibling } from '../platform/node-write.impure.ts';
import { readTarget } from './target-read.impure.ts';
import { driftRefusal } from './target-step.pure.ts';
import type { TargetChange } from './target.types.ts';

interface Staged {
  readonly path: string;
  readonly location: string;
  readonly temporary: string | undefined;
  readonly refusal: IndexRefusal | undefined;
}

function writeFailed(path: string): IndexRefusal {
  return { path, refusal: 'INDEXES__WRITE_FAILED' };
}

function staged(root: string, change: TargetChange): Staged {
  const location = hostPathOf(root, [change.path]);
  const temporary = stageHostSibling(location, change.after);
  const drift = driftRefusal(change.path, change.before, readTarget(root, change.path));
  return {
    path: change.path,
    location,
    temporary,
    refusal: drift ?? (temporary === undefined ? writeFailed(change.path) : undefined),
  };
}

function renamed({ temporary, location }: Staged): boolean {
  return temporary !== undefined && renameHostFile(temporary, location);
}

function discard(files: readonly Staged[]): void {
  for (const { temporary } of files) if (temporary !== undefined) removeHostFile(temporary);
}

export function writeTargets(
  root: string,
  changes: readonly TargetChange[],
): { written: readonly string[]; refused: readonly IndexRefusal[] } {
  const files = changes.map((change) => staged(root, change));
  const refused = files.flatMap(({ refusal }) => (refusal === undefined ? [] : [refusal]));
  if (refused.length > 0) {
    discard(files);
    return { written: [], refused };
  }

  const failed = files.filter((file) => !renamed(file));
  discard(failed);
  return {
    written: files.filter((file) => !failed.includes(file)).map(({ path }) => path),
    refused: failed.map(({ path }) => writeFailed(path)),
  };
}
