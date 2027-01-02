import { resolvedKindOf, useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { usageRefusal } from '../argv/usage.pure.ts';
import type { MarkdownReading } from '../run/config-reading.types.ts';
import { CANNOT_REPORT } from '../run/exit-codes.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { listEachFolders } from './each-folders.impure.ts';
import { eachTermination } from './each-response.pure.ts';
import type { EachCall, EachRun, EachTermination, GovernedFolder } from './each.types.ts';

const isNotFound = ({ faults }: MarkdownReading): boolean => faults.some(({ code }) => code === 'CONFIG_NOT_FOUND');

function runIn({ root, reading }: GovernedFolder, rest: readonly string[], cwd: string): EachRun {
  const { file: config, lines } = reading;
  const answer = run([...rest, '--root', root, '--config', config], cwd, reading);
  const wayOut = isNotFound(reading) ? lines.map((line) => `${line}\n`).join('') : '';
  return { root, config, ...answer, stderr: wayOut + answer.stderr };
}

export async function runEach(
  rest: readonly string[],
  folder: string,
  { cwd, configs }: EachCall,
): Promise<EachTermination> {
  useHostBase(cwd);
  const roots = resolvedKindOf(folder) === 'directory' ? listEachFolders(folder) : undefined;
  if (roots === undefined) {
    return { stdout: '', stderr: usageRefusal(`${folder} is not a folder that exists`), code: CANNOT_REPORT };
  }

  const folders = await Promise.all(roots.map(async (root) => ({ root, reading: await configs.readIn(root) })));
  return eachTermination(folder, {
    runs: folders.flatMap(({ root, reading }) => (reading === undefined ? [] : [runIn({ root, reading }, rest, cwd)])),
    ungoverned: folders.filter(({ reading }) => reading === undefined).map(({ root }) => root),
  });
}
