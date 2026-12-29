import type { Ports, ProcessEnvironment } from '@hancrafted/kernel';
import type { CliResult, Launch, LaunchPorts } from './agent-cli.types.ts';
import { isTelemetryVariable } from './export-environment.pure.ts';

const isGitVariable = (name: string): boolean => name.startsWith('GIT_');

const isOmitted = (name: string): boolean => isGitVariable(name) || name === 'CLAUDECODE';

export const childEnvironment = (
  machine: Pick<Ports['machine'], 'baseEnvironment'>,
  additions: Readonly<Record<string, string>> = {},
): ProcessEnvironment =>
  machine.baseEnvironment(
    Object.fromEntries(Object.entries(additions).filter(([name]) => !isOmitted(name))),
    (name) => isOmitted(name) || isTelemetryVariable(name),
  );

export async function launchCli(ports: LaunchPorts, launch: Launch): Promise<CliResult> {
  const result = await ports.proc.run({
    command: launch.command,
    args: launch.args,
    cwd: launch.cwd,
    environment: childEnvironment(ports.machine, launch.environment),
    output: 'capture',
    timeoutMilliseconds: launch.timeoutMilliseconds,
  });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.code ?? -1,
    timedOut: result.timedOut === true,
  };
}
