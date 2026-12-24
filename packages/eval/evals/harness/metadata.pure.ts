import type { SkillCall, ToolCall } from './tool-call.types.ts';

export interface RunMetadata {
  readonly toolCalls: readonly ToolCall[];
  readonly toolCallsObserved: boolean;
  readonly files: Readonly<Record<string, string>>;
  readonly removedFiles?: readonly string[];
  readonly unshownFiles?: readonly string[];
  readonly changedRefs?: readonly string[];
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly skillCalls?: readonly SkillCall[];
}

export interface GraderContext {
  readonly metadata?: Partial<RunMetadata>;
  readonly config?: Readonly<Record<string, unknown>>;
}
