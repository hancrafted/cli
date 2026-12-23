import type { AbsolutePath, Ports, ProcessEnvironment } from '@hancrafted/kernel';
import { isGitVariable } from './git-environment.ts';
import { isTelemetryVariable } from './traces/export-environment.pure.ts';

export interface CliResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly timedOut: boolean;
}

export interface Launch {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: AbsolutePath;
  readonly environment?: Readonly<Record<string, string>>;
  readonly withheldVariables?: readonly string[];
  readonly input?: string;
  readonly timeoutMilliseconds: number;
}

export type LaunchPorts = Pick<Ports, 'proc' | 'machine'>;

const isOmitted = (name: string): boolean => isGitVariable(name) || name === 'CLAUDECODE';

export const childEnvironment = (
  machine: Pick<Ports['machine'], 'baseEnvironment'>,
  additions: Readonly<Record<string, string>> = {},
  withheld: readonly string[] = [],
): ProcessEnvironment =>
  machine.baseEnvironment(
    Object.fromEntries(Object.entries(additions).filter(([name]) => !isOmitted(name))),
    (name) => isOmitted(name) || isTelemetryVariable(name) || withheld.includes(name),
  );

export const gitEnvironment = (machine: Pick<Ports['machine'], 'baseEnvironment'>): ProcessEnvironment =>
  machine.baseEnvironment({}, isGitVariable);

export async function launchCli(ports: LaunchPorts, launch: Launch): Promise<CliResult> {
  const result = await ports.proc.run({
    command: launch.command,
    args: launch.args,
    cwd: launch.cwd,
    environment: childEnvironment(ports.machine, launch.environment, launch.withheldVariables),
    output: 'capture',
    input: launch.input,
    timeoutMilliseconds: launch.timeoutMilliseconds,
  });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.code ?? -1,
    timedOut: result.timedOut === true,
  };
}
