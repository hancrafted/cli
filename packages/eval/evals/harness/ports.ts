import type { AbsolutePath, AgentUsage } from '@hancrafted/kernel';
import type { ToolCall } from './tool-call.types.ts';

export type Checkout = 'main' | 'linked-worktree';

export interface AgentRequest {
  readonly message: string;
  readonly skill: string;
  readonly fixture?: AbsolutePath;
  readonly checkout?: Checkout;
  readonly ref: string;
  readonly traceparent?: string;
}

export interface AgentResult {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
  readonly toolCallsObserved: boolean;
  readonly files: Readonly<Record<string, string>>;
  readonly removedFiles: readonly string[];
  readonly changedRefs: readonly string[];
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly milliseconds?: number;
  readonly usage?: AgentUsage;
}

export interface Agent {
  run(request: AgentRequest): Promise<AgentResult>;
}
