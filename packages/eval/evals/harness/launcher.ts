import { withoutGitVariables } from './git-environment.ts';
import { runProcess, type ProcessResult } from './process.ts';

export interface Launch {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly parentEnvironment: NodeJS.ProcessEnv;
  readonly environment?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds: number;
}

export function childEnvironment(
  parentEnvironment: NodeJS.ProcessEnv,
  additions: Readonly<Record<string, string>> = {},
): NodeJS.ProcessEnv {
  const inherited = Object.entries(withoutGitVariables(parentEnvironment)).filter(([name]) => name !== 'CLAUDECODE');
  return { ...Object.fromEntries(inherited), ...additions };
}

export function launchCli(launch: Launch): Promise<ProcessResult> {
  return runProcess({
    command: launch.command,
    args: launch.args,
    cwd: launch.cwd,
    env: childEnvironment(launch.parentEnvironment, launch.environment),
    timeoutMilliseconds: launch.timeoutMilliseconds,
  });
}
