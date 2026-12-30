import { hostPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';

export { hostPorts };

export type Variables = Readonly<Record<string, string | undefined>>;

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
