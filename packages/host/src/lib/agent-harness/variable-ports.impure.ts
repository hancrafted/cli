import type { Ports } from '@hancrafted/kernel';
import { memoryPorts } from '../memory-ports.impure.ts';
import { treeAssets } from '../node-assets.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { sourceTreeRoot } from '../source-tree.impure.ts';

export function hostPorts(variables: Readonly<Record<string, string | undefined>>): Ports {
  return { ...nodePorts(treeAssets(sourceTreeRoot())), machine: memoryPorts({ variables }).machine };
}
