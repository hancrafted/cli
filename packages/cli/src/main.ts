import { releasedAssets } from '@hancrafted/adr';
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
import { DEFAULT_EXIT_CODES } from './lib/exit-codes.pure.ts';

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
const running = {
  io,
  watchFailures,
  endAs: (outcome: Outcome) => void (process.exitCode = DEFAULT_EXIT_CODES[outcome]),
  stopAs: (outcome: Outcome) => process.exit(DEFAULT_EXIT_CODES[outcome]),
};
await endingEveryError(running, async () => {
  const cwd = workingDirectory();
  const ports = nodePorts(await assetsOfThisRuntime());
  return execute(process.argv.slice(2), compose(ports, cwd), { io, cwd });
});
