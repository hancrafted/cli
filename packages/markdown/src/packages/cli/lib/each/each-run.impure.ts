import { resolvedKindOf, useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { DEFAULT_CONFIG, usageRefusal } from '../argv/usage.pure.ts';
import { CANNOT_REPORT } from '../run/exit-codes.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { eachChildPath, listEachFolders } from './each-folders.impure.ts';
import { eachTermination } from './each-response.pure.ts';
import type { EachRun, EachTermination } from './each.types.ts';

export function runEach(rest: readonly string[], folder: string, cwd: string): EachTermination {
  useHostBase(cwd);
  const listing = resolvedKindOf(folder) === 'directory' ? listEachFolders(folder) : undefined;
  if (listing === undefined) {
    return { stdout: '', stderr: usageRefusal(`${folder} is not a folder that exists`), code: CANNOT_REPORT };
  }

  const runs: EachRun[] = listing.governed.map((root) => {
    const config = eachChildPath(root, DEFAULT_CONFIG);
    return { root, config, ...run([...rest, '--root', root, '--config', config], cwd) };
  });
  return eachTermination(folder, { runs, ungoverned: listing.ungoverned });
}
