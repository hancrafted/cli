import type { HostEntry } from '../platform/node-host.types.ts';
import type { TargetRead, TargetStep } from './target.types.ts';

interface StepQuestion {
  readonly at: string;
  readonly name: string;
  readonly wanted: 'directory' | 'file';
}

const NOUNS = { directory: 'folder', file: 'file' } as const;

function refused(cause: string): TargetStep & { kind: 'refused' } {
  return { kind: 'refused', cause };
}

function missing(entries: readonly HostEntry[], { at, name, wanted }: StepQuestion): TargetStep {
  const twin = entries.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (twin !== undefined) return refused(`${at} differs only in case from ${twin.name}, which exists`);
  return wanted === 'file' ? { kind: 'absent' } : refused(`the folder ${at}/ does not exist`);
}

export function targetStep(entries: readonly HostEntry[] | undefined, question: StepQuestion): TargetStep {
  const { at, name, wanted } = question;
  if (entries === undefined) return refused(`the folder that holds ${at} cannot be read`);

  const entry = entries.find((candidate) => candidate.name === name);
  if (entry === undefined) return missing(entries, question);
  if (entry.kind === 'symlink') return refused(`${at} is a symlink, and an index is never written through one`);
  return entry.kind === wanted ? { kind: 'found' } : refused(`${at} is not a ${NOUNS[wanted]}`);
}

export function driftCause(before: string | undefined, now: TargetRead): string | undefined {
  if (now.kind === 'refused') return now.cause;
  const text = now.kind === 'text' ? now.text : undefined;
  return text === before ? undefined : 'it changed since it was read; run the command again';
}
