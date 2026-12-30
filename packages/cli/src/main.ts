import type { AbsolutePath, Assets, ExitCode, Ports } from '@hancrafted/kernel';
import { releasedAssets } from '@hancrafted/adr';
import { embeddedAssets, nodeIo, nodePorts, sourceTreeRoot, treeAssets, workingDirectory } from '@hancrafted/host';
import { compose } from './lib/compose.impure.ts';
import { execute } from './lib/execute.impure.ts';

function assetsOfTree(root: AbsolutePath): Assets {
  const assets = treeAssets(root);
  return workingDirectory() === root ? assets : releasedAssets(assets);
}

async function assetsOfThisRuntime(): Promise<Assets> {
  if (process.versions.bun === undefined) return assetsOfTree(sourceTreeRoot());
  const { EMBEDDED } = await import('./embedded.generated.ts');
  return embeddedAssets(EMBEDDED);
}

const surroundings = { io: nodeIo(), cwd: workingDirectory() };

async function run(): Promise<ExitCode> {
  const assets = await assetsOfThisRuntime();
  let ports: Ports;
  try {
    ports = nodePorts(assets);
  } catch (error) {
    surroundings.io.err(`hancrafted: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
  return execute(process.argv.slice(2), compose(ports, surroundings.cwd), surroundings);
}

process.exitCode = await run();
