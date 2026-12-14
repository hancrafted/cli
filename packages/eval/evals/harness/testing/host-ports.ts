import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Assets, Ports } from '@hancrafted/kernel';

export type Variables = Readonly<Record<string, string | undefined>>;

export function hostPorts(variables: Variables, assets: Assets = treeAssets(sourceTreeRoot())): Ports {
  return { ...nodePorts(assets), machine: memoryPorts({ variables }).machine };
}

export interface CliEntry {
  readonly node: string;
  readonly main: string;
}

export interface CliCall {
  readonly cwd: string;
  readonly variables: Variables;
}

export function cliRunner(entry: CliEntry) {
  return (argv: readonly string[], call: CliCall) => {
    const ports = hostPorts(call.variables);
    return ports.proc.run({
      command: entry.node,
      args: [entry.main, ...argv],
      cwd: call.cwd as AbsolutePath,
      environment: ports.machine.baseEnvironment(),
      output: 'capture',
    });
  };
}
