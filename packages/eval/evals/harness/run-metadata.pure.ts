import type { AgentUsage } from '@hancrafted/kernel';
import { isRecord } from './guards.pure.ts';
import type { RunMetadata } from './metadata.pure.ts';
import type { AgentResult } from './ports.ts';
import type { ToolCall } from './tool-call.types.ts';

export interface SkillCall {
  readonly name: string;
  readonly input: unknown;
}

export interface PromptfooMetadata extends RunMetadata {
  readonly skillCalls: readonly SkillCall[];
  readonly milliseconds?: number;
  readonly usage?: AgentUsage;
}

const skillCallsOf = (toolCalls: readonly ToolCall[]): SkillCall[] =>
  toolCalls.flatMap(({ name, input }) =>
    name.toLowerCase() === 'skill' && isRecord(input) && typeof input.skill === 'string'
      ? [{ name: input.skill, input }]
      : [],
  );

export const runMetadata = ({
  toolCalls,
  toolCallsObserved,
  files,
  removedFiles,
  changedRefs,
  exitCode,
  stderr,
  timedOut,
  milliseconds,
  usage,
}: AgentResult): PromptfooMetadata => ({
  toolCalls,
  skillCalls: skillCallsOf(toolCalls),
  toolCallsObserved,
  files,
  removedFiles,
  changedRefs,
  exitCode,
  stderr,
  timedOut,
  ...(milliseconds === undefined ? {} : { milliseconds }),
  ...(usage === undefined ? {} : { usage }),
});

export function changedFiles(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(Object.entries(after).filter(([name, content]) => before[name] !== content));
}

export function removedFiles(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): string[] {
  return Object.keys(before)
    .filter((name) => !(name in after))
    .sort();
}

export function changedRefs(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((name) => before[name] !== after[name])
    .sort();
}

export function runFailure({ timedOut, exitCode, output }: AgentResult): string | undefined {
  if (timedOut) return 'run failed: timed out';
  if (exitCode !== 0) return `run failed: exit ${exitCode}`;
  return output.trim() === '' ? 'run failed: empty output' : undefined;
}
