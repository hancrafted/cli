import type { Assets, Ports } from '@hancrafted/kernel';

import { embeddedAssets } from './embedded-assets.impure.ts';
import { nodeClock } from './node-clock.impure.ts';
import { nodeFs } from './node-fs.impure.ts';
import { nodeHash } from './node-hash.impure.ts';
import { nodeMachine } from './node-machine.impure.ts';
import { createNodeProc } from './node-proc.impure.ts';
import { selfCommand } from './self-command.pure.ts';

export function nodePorts(assets: Assets = embeddedAssets({})): Ports {
  return {
    fs: nodeFs,
    proc: createNodeProc(process.platform, selfCommand(process.execPath, process.argv[1])),
    clock: nodeClock,
    machine: nodeMachine(),
    assets,
    hash: nodeHash,
  } satisfies Ports;
}
