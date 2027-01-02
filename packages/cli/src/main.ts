import { releasedAssets } from '@hancrafted/adr';
import { DEFAULT_EXIT_CODES } from '@hancrafted/config';
import {
  embeddedAssets,
  nodeIo,
  nodePorts,
  sourceTreeRoot,
  treeAssets,
  workingDirectory,
  watchFailures,
} from '@hancrafted/host';
import type { AbsolutePath, Assets, Outcome } from '@hancrafted/kernel';

import { compose } from './lib/compose.impure.ts';
import { execute, endingEveryError } from './lib/execute.impure.ts';

function assetsOfTree(root: AbsolutePath): Assets {
  const assets = treeAssets(root);
  return workingDirectory() === root ? assets : releasedAssets(assets);
}

async function assetsOfThisRuntime(): Promise<Assets> {
  if (process.versions.bun === undefined) return assetsOfTree(sourceTreeRoot());
  const { EMBEDDED } = await import('./embedded.generated.ts');
  return embeddedAssets(EMBEDDED);
}

const io = nodeIo();
let exitCodes = DEFAULT_EXIT_CODES;
const running = {
  io,
  watchFailures,
  endAs: (outcome: Outcome) => void (process.exitCode = exitCodes[outcome]),
  stopAs: (outcome: Outcome) => process.exit(exitCodes[outcome]),
};
await endingEveryError(running, async () => {
  const cwd = workingDirectory();
  const ports = nodePorts(await assetsOfThisRuntime());
  return execute(process.argv.slice(2), {
    io,
    fs: ports.fs,
    cwd,
    commandsWith: (settings) => compose(ports, cwd, { ...settings, say: (line) => io.err(`${line}\n`) }),
    useExitCodes: (chosen) => void (exitCodes = chosen),
  });
});
