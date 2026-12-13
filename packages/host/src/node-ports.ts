import type { Ports } from '@hancrafted/kernel';
import { nodeClock } from './node-clock.ts';
import { nodeFs } from './node-fs.ts';
import { nodeMachine } from './node-machine.ts';
import { createNodeProc } from './node-proc.ts';

export function nodePorts(): Ports {
  return {
    fs: nodeFs,
    proc: createNodeProc(process.platform),
    clock: nodeClock,
    machine: nodeMachine(),
  } satisfies Ports;
}
