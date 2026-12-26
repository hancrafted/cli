import type { PathRefusal } from '../../../response-contract/index.ts';
import { hostPathOf } from '../platform/node-host.impure.ts';
import { removeHostFile, renameHostFile, stageHostSibling } from '../platform/node-write.impure.ts';
import { readTarget } from './target-read.impure.ts';
import { driftCause } from './target-step.pure.ts';
import type { TargetChange } from './target.types.ts';

interface Staged {
  readonly path: string;
  readonly location: string;
  readonly temporary: string | undefined;
  readonly refusal: string | undefined;
}

const NOT_WRITABLE = 'it cannot be written';

function staged(root: string, change: TargetChange): Staged {
  const location = hostPathOf(root, [change.path]);
  const temporary = stageHostSibling(location, change.after);
  const drift = driftCause(change.before, readTarget(root, change.path));
  return {
    path: change.path,
    location,
    temporary,
    refusal: drift ?? (temporary === undefined ? NOT_WRITABLE : undefined),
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
): { written: readonly string[]; refused: readonly PathRefusal[] } {
  const files = changes.map((change) => staged(root, change));
  const refused = files.flatMap(({ path, refusal }) => (refusal === undefined ? [] : [{ path, cause: refusal }]));
  if (refused.length > 0) {
    discard(files);
    return { written: [], refused };
  }

  const failed = files.filter((file) => !renamed(file));
  discard(failed);
  return {
    written: files.filter((file) => !failed.includes(file)).map(({ path }) => path),
    refused: failed.map(({ path }) => ({ path, cause: NOT_WRITABLE })),
  };
}
