import type { Assets, Ports } from '@hancrafted/kernel';
import { embeddedAssets } from './embedded-assets.ts';
import { nodeClock } from './node-clock.ts';
import { nodeFs } from './node-fs.ts';
import { nodeMachine } from './node-machine.ts';
import { createNodeProc } from './node-proc.ts';

export function nodePorts(assets: Assets = embeddedAssets({})): Ports {
  return {
    fs: nodeFs,
    proc: createNodeProc(process.platform),
    clock: nodeClock,
    machine: nodeMachine(),
    assets,
  } satisfies Ports;
}
