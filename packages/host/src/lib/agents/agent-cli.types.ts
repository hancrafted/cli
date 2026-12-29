import type { AbsolutePath, AgentAnswer, AgentTraits, Ports } from '@hancrafted/kernel';

export type ParsedRun = Pick<AgentAnswer, 'output' | 'toolCalls'>;

export interface ArgsContext {
  readonly skill: string | undefined;
  readonly message: string;
  readonly sessionId: string;
  readonly root: string;
  readonly model: string | undefined;
  readonly effort: string | undefined;
  readonly contextWindow: number | undefined;
  readonly scripts: readonly string[];
}

export interface CliSpec extends Pick<AgentTraits, 'efforts' | 'contextWindows' | 'toolCallsObserved'> {
  readonly binaryName: string;
  readonly skillDir: string;
  readonly workspaceFiles?: Readonly<Record<string, string>>;
  traceEnvironment?(receiver: string, traceContent: boolean): Readonly<Record<string, string>>;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
}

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
  readonly timeoutMilliseconds: number;
}

export type LaunchPorts = Pick<Ports, 'proc' | 'machine'>;

export type JudgePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export type AgentsPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>;

export interface JudgeOptions {
  readonly binary?: string;
  readonly model?: string;
  readonly timeoutMilliseconds?: number;
  readonly leaseEnvironment?: Readonly<Record<string, string>>;
}
