import type { AbsolutePath } from './brand.types.ts';

export type AgentName = 'claude' | 'copilot' | 'antigravity' | 'codex' | 'fake';

export type IsolatedAgentName = Extract<AgentName, 'claude' | 'copilot' | 'fake'>;

export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

export interface AgentTraits {
  readonly efforts: readonly string[];
  readonly contextWindows: readonly number[];
  readonly skillFolder: string;
  readonly files: Readonly<Record<string, string>>;
  readonly toolCallsObserved: boolean;
  readonly refusal?: string;
}

export interface FolderPlace {
  readonly kind: 'folder';
  readonly root: AbsolutePath;
}

export interface IsolatedRepositoryPlace {
  readonly kind: 'isolated';
  readonly repository: AbsolutePath;
  readonly commit: string;
}

export type AgentPlace = FolderPlace | IsolatedRepositoryPlace;

type AgentAtPlace =
  | { readonly agent: AgentName; readonly place: FolderPlace }
  | { readonly agent: IsolatedAgentName; readonly place: IsolatedRepositoryPlace };

export interface AgentTrace {
  readonly traceparent: string;
  readonly receiverPort: number;
  readonly runId?: string;
  readonly content?: boolean;
}

interface AgentTaskDetails {
  readonly message: string;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly contextWindow?: number;
  readonly trace?: AgentTrace;
  readonly environment?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds?: number;
}

export type AgentTask = AgentTaskDetails & AgentAtPlace;

export interface AgentAnswer {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly refusedConnections?: readonly string[];
}

export interface AgentQuestion {
  readonly agent: Extract<AgentName, 'claude' | 'copilot'>;
  readonly message: string;
  readonly model?: string;
  readonly environment?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds?: number;
}

export type AgentReply = Omit<AgentAnswer, 'toolCalls' | 'refusedConnections'>;

export interface AgentLaunchSettings {
  readonly binaries?: Readonly<Partial<Record<AgentName, string>>>;
  readonly realCliRemedy?: string;
}

export interface AgentHarness {
  readonly traits: (agent: AgentName) => AgentTraits;
  run(task: AgentTask): Promise<AgentAnswer>;
  ask(question: AgentQuestion): Promise<AgentReply>;
}
