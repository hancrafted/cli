import type { AbsolutePath } from '@hancrafted/kernel';
import { nodeIo, nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { compose } from './compose.ts';
import { execute } from './execute.ts';

const surroundings = { io: nodeIo(), cwd: process.cwd() as AbsolutePath };
const ports = nodePorts(treeAssets(sourceTreeRoot()));
process.exitCode = await execute(process.argv.slice(2), compose(ports, surroundings.cwd), surroundings);
