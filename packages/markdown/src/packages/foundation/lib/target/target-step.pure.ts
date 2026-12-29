import type { IndexRefusal, IndexRefusalCode } from '../../../response-contract/index.ts';
import type { HostEntry } from '../platform/node-host.types.ts';
import type { TargetRead, TargetRefused, TargetStep } from './target.types.ts';

interface StepQuestion {
  readonly at: string;
  readonly name: string;
  readonly wanted: 'directory' | 'file';
}

const WRONG_KIND = { directory: 'INDEXES__NOT_A_FOLDER', file: 'INDEXES__NOT_A_FILE' } as const;

function refused(path: string, refusal: IndexRefusalCode): TargetRefused {
  return { kind: 'refused', path, refusal };
}

function missing(entries: readonly HostEntry[], { at, name, wanted }: StepQuestion): TargetStep {
  const twin = entries.some((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (twin) return refused(at, 'INDEXES__CASE_MISMATCH');
  return wanted === 'file' ? { kind: 'absent' } : refused(at, 'INDEXES__FOLDER_MISSING');
}

export function targetStep(entries: readonly HostEntry[] | undefined, question: StepQuestion): TargetStep {
  const { at, name, wanted } = question;
  if (entries === undefined) return refused(at, 'INDEXES__FOLDER_UNREADABLE');

  const entry = entries.find((candidate) => candidate.name === name);
  if (entry === undefined) return missing(entries, question);
  if (entry.kind === 'symlink') return refused(at, 'INDEXES__SYMLINK');
  return entry.kind === wanted ? { kind: 'found' } : refused(at, WRONG_KIND[wanted]);
}

export function driftRefusal(path: string, before: string | undefined, now: TargetRead): IndexRefusal | undefined {
  if (now.kind === 'refused') return { path: now.path, refusal: now.refusal };
  const text = now.kind === 'text' ? now.text : undefined;
  return text === before ? undefined : { path, refusal: 'INDEXES__CHANGED' };
}
