import path from 'node:path';
import type { AgentResult, ToolCall } from './ports.ts';

export interface RunMetadata {
  readonly toolCalls: readonly ToolCall[];
  readonly toolCallsObserved: boolean;
  readonly files: Readonly<Record<string, string>>;
  readonly exitCode: number;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export interface GraderContext {
  readonly metadata?: Partial<RunMetadata>;
  readonly config?: Readonly<Record<string, unknown>>;
}

export const runMetadata = ({
  toolCalls,
  toolCallsObserved,
  files,
  exitCode,
  stderr,
  timedOut,
}: AgentResult): RunMetadata => ({
  toolCalls,
  toolCallsObserved,
  files,
  exitCode,
  stderr,
  timedOut,
});

export function changedFiles(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(Object.entries(after).filter(([name, content]) => before[name] !== content));
}

export function runFailure({ timedOut, exitCode, output }: AgentResult): string | undefined {
  if (timedOut) return 'run failed: timed out';
  if (exitCode !== 0) return `run failed: exit ${exitCode}`;
  return output.trim() === '' ? 'run failed: empty output' : undefined;
}

export function fixtureFolder(skillFolder: string, name: string): string {
  const folder = path.resolve(skillFolder, 'fixtures');
  const resolved = path.resolve(folder, name);
  if (name === '' || path.isAbsolute(name) || !resolved.startsWith(`${folder}${path.sep}`)) {
    throw new Error(`fixture "${name}" must name a folder under ${folder}`);
  }
  return resolved;
}
