export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

/** One headless message to an agent, run in a workspace built from the case's fixture and the skill at a git ref. */
export interface AgentRequest {
  readonly message: string;
  readonly skill: string;
  /** The skill's `fixtures/<name>/` folder, absolute; absent when the case starts from an empty workspace. */
  readonly fixture?: string;
  /** A commit SHA the skill is installed from. */
  readonly ref: string;
  /** W3C trace context from promptfoo, passed on so the CLI's spans join the run's trace. */
  readonly traceparent?: string;
}

export interface AgentResult {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
  /** False when the CLI exposes no tool calls, so an empty `toolCalls` means unknown, not none. */
  readonly toolCallsObserved: boolean;
  /** Files the run added or changed in the workspace, by relative path; the fixture's untouched files are left out. */
  readonly files: Readonly<Record<string, string>>;
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export interface Agent {
  run(request: AgentRequest): Promise<AgentResult>;
}
