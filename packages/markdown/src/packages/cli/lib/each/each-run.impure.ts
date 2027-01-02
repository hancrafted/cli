import { resolvedKindOf, useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { usageRefusal } from '../argv/usage.pure.ts';
import { CANNOT_REPORT } from '../run/exit-codes.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { listEachFolders } from './each-folders.impure.ts';
import { eachTermination } from './each-response.pure.ts';
import type { EachCall, EachRun, EachTermination, GovernedFolder } from './each.types.ts';

export async function runEach(
  rest: readonly string[],
  folder: string,
  { cwd, configs }: EachCall,
): Promise<EachTermination> {
  useHostBase(cwd);
  const listing = resolvedKindOf(folder) === 'directory' ? listEachFolders(folder, configs.fileIn) : undefined;
  if (listing === undefined) {
    return { stdout: '', stderr: usageRefusal(`${folder} is not a folder that exists`), code: CANNOT_REPORT };
  }

  const runIn = async ({ root, config }: GovernedFolder): Promise<EachRun> => {
    const reading = await configs.read(config);
    return { root, config, ...run([...rest, '--root', root, '--config', config], cwd, reading) };
  };
  return eachTermination(folder, {
    runs: await Promise.all(listing.governed.map(runIn)),
    ungoverned: listing.ungoverned,
  });
}
