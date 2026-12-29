import type { Assets } from '@hancrafted/kernel';
import { embeddedAssets, nodeIo, nodePorts, sourceTreeRoot, treeAssets, workingDirectory } from '@hancrafted/host';
import { compose } from './lib/compose.impure.ts';
import { execute } from './lib/execute.impure.ts';

async function assetsOfThisRuntime(): Promise<Assets> {
  if (process.versions.bun === undefined) return treeAssets(sourceTreeRoot());
  const { EMBEDDED } = await import('./embedded.generated.ts');
  return embeddedAssets(EMBEDDED);
}

const surroundings = { io: nodeIo(), cwd: workingDirectory() };
const ports = nodePorts(await assetsOfThisRuntime());
process.exitCode = await execute(process.argv.slice(2), compose(ports, surroundings.cwd), surroundings);
