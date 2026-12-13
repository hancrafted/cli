import type { Assets, Ports } from '@hancrafted/kernel';
import { embeddedAssets } from './embedded-assets.impure.ts';
import { nodeClock } from './node-clock.impure.ts';
import { nodeFs } from './node-fs.impure.ts';
import { nodeMachine } from './node-machine.impure.ts';
import { createNodeProc } from './node-proc.impure.ts';

export function nodePorts(assets: Assets = embeddedAssets({})): Ports {
  return {
    fs: nodeFs,
    proc: createNodeProc(process.platform),
    clock: nodeClock,
    machine: nodeMachine(),
    assets,
  } satisfies Ports;
}
