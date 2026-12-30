import type { AbsolutePath, AgentAnswer, AgentTraits, Ports } from '@hancrafted/kernel';
import type { AccessDescription, IsolatedEnvironment, IsolationPorts } from '../isolation/isolation.types.ts';

export type ParsedRun = Pick<AgentAnswer, 'output' | 'toolCalls' | 'usage' | 'models' | 'failure'>;

export interface ArgsContext {
  readonly skill: string | undefined;
  readonly message: string;
  readonly sessionId: string;
  readonly root: string;
  readonly model: string | undefined;
  readonly effort: string | undefined;
  readonly contextWindow: number | undefined;
  readonly scripts: readonly string[];
  readonly usageReport?: string;
}

export interface SignInToken {
  readonly keychainService: string;
  readonly variable: string;
  readonly kind: string;
}

export type SignInVariable = Readonly<Record<string, string>>;

export interface IsolatedLaunch {
  readonly access: AccessDescription;
  readonly signIn?: SignInToken;
  readonly environment: Readonly<Record<string, string>>;
  readonly folders: Readonly<Record<string, string>>;
  args(context: ArgsContext): string[];
}

export interface CliSpec extends Pick<AgentTraits, 'efforts' | 'contextWindows' | 'toolCallsObserved'> {
  readonly binaryName: string;
  readonly skillDir: string;
  readonly workspaceFiles?: Readonly<Record<string, string>>;
  traceEnvironment?(receiver: string, traceContent: boolean): Readonly<Record<string, string>>;
  args(context: ArgsContext): string[];
  readonly usageReportName?: string;
  parse(stdout: string, usageReport?: string): ParsedRun;
  modelAnswered?(stdout: string): boolean;
  readonly isolated?: IsolatedLaunch;
}

export interface CliResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly timedOut: boolean;
  readonly milliseconds: number;
}

export interface Launch {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: AbsolutePath;
  readonly environment?: Readonly<Record<string, string>>;
  readonly isolation?: IsolatedEnvironment;
  readonly input?: string;
  readonly timeoutMilliseconds: number;
}

export type LaunchPorts = Pick<Ports, 'proc' | 'machine'>;

export type JudgePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export type AgentHarnessPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'> & Pick<IsolationPorts, 'dial'>;
