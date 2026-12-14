import { resolvedKindOf, useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { DEFAULT_CONFIG, usageRefusal } from '../argv/usage.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { listEachFolders } from './each-folders.impure.ts';
import { eachChildPath, eachTermination } from './each-response.pure.ts';
import type { EachRun, EachTermination } from './each.types.ts';

const CANNOT_REPORT = 2;

export function runEach(rest: readonly string[], folder: string, cwd: string): EachTermination {
  useHostBase(cwd);
  const kind = resolvedKindOf(folder);
  if (kind === undefined) return eachTermination(folder, { present: false, runs: [], ungoverned: [] });

  const listing = listEachFolders(folder);
  if (kind !== 'directory' || listing === undefined) {
    return { stdout: '', stderr: usageRefusal(`${folder} is not a folder`), code: CANNOT_REPORT };
  }

  const runs: EachRun[] = listing.governed.map((root) => {
    const config = eachChildPath(root, DEFAULT_CONFIG);
    return { root, config, ...run([...rest, '--root', root, '--config', config], cwd) };
  });
  return eachTermination(folder, { present: true, runs, ungoverned: listing.ungoverned });
}
