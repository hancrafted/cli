import type { RunMetadata } from './metadata.pure.ts';
import type { AgentResult } from './ports.ts';

export const runMetadata = ({
  toolCalls,
  toolCallsObserved,
  files,
  removedFiles,
  unshownFiles,
  changedRefs,
  exitCode,
  stderr,
  timedOut,
  skillCalls,
}: AgentResult): RunMetadata => ({
  toolCalls,
  toolCallsObserved,
  files,
  removedFiles,
  unshownFiles,
  changedRefs,
  exitCode,
  stderr,
  timedOut,
  ...(skillCalls === undefined ? {} : { skillCalls }),
});

export interface Snapshot {
  readonly files: Readonly<Record<string, string>>;
  readonly unshown: readonly string[];
}

type WorkspaceChanges = Pick<AgentResult, 'files' | 'removedFiles' | 'unshownFiles'>;

const pathsIn = ({ files, unshown }: Snapshot): string[] => [...Object.keys(files), ...unshown];

const missingFrom = (paths: readonly string[], others: readonly string[]): string[] => {
  const known = new Set(others);
  return paths.filter((path) => !known.has(path)).sort();
};

export const workspaceChanges = (before: Snapshot, after: Snapshot): WorkspaceChanges => ({
  files: Object.fromEntries(Object.entries(after.files).filter(([name, content]) => before.files[name] !== content)),
  removedFiles: missingFrom(pathsIn(before), pathsIn(after)),
  unshownFiles: missingFrom(after.unshown, before.unshown),
});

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
