import type { AbsolutePath } from '@hancrafted/kernel';
import { nodeIo, nodePorts } from '@hancrafted/host';
import { compose } from './compose.ts';
import { execute } from './execute.ts';

const surroundings = { io: nodeIo(), cwd: process.cwd() as AbsolutePath };
process.exitCode = await execute(process.argv.slice(2), compose(nodePorts(), surroundings.cwd), surroundings);
