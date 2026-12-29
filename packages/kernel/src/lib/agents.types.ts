import type { AbsolutePath } from './brand.types.ts';

export type AgentName = 'claude' | 'copilot' | 'antigravity' | 'codex' | 'fake';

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

export type AgentPlace =
  | { readonly kind: 'folder'; readonly root: AbsolutePath }
  | { readonly kind: 'isolated'; readonly repository: AbsolutePath; readonly commit: string };

export interface AgentTrace {
  readonly traceparent: string;
  readonly receiverPort: number;
  readonly runId?: string;
  readonly content?: boolean;
}

export interface AgentTask {
  readonly agent: AgentName;
  readonly message: string;
  readonly skill?: string;
  readonly place: AgentPlace;
  readonly model?: string;
  readonly effort?: string;
  readonly contextWindow?: number;
  readonly trace?: AgentTrace;
  readonly environment?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds?: number;
}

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

export interface Agents {
  readonly traits: (agent: AgentName) => AgentTraits;
  run(task: AgentTask): Promise<AgentAnswer>;
  ask(question: AgentQuestion): Promise<AgentReply>;
}
