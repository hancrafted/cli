import type { AbsolutePath } from '@hancrafted/kernel';

export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

export interface AgentRequest {
  readonly message: string;
  readonly skill: string;
  readonly fixture?: AbsolutePath;
  readonly ref: string;
  readonly traceparent?: string;
}

export interface AgentResult {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
  readonly toolCallsObserved: boolean;
  readonly files: Readonly<Record<string, string>>;
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export interface Agent {
  run(request: AgentRequest): Promise<AgentResult>;
}
