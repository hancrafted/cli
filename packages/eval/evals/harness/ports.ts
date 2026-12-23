import type { AbsolutePath } from '@hancrafted/kernel';
import type { SkillInstall } from './skill-install.types.ts';
import type { ToolCall } from './tool-call.types.ts';

export interface AgentRequest {
  readonly message: string;
  readonly install: SkillInstall;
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
