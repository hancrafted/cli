import type { Deletion, DeletionOf } from './deletion.types.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';
import type { Change, ChoiceRecord, Conflict, Unreadable } from './sync.types.ts';

const LINK_PROBLEMS = {
  missing: 'is missing',
  wrong: 'points somewhere else',
} as const;

const RELINKED = {
  missing: 'it was missing',
  wrong: 'the old link pointed somewhere else',
} as const;

const deletedBecause = ({ reason, isEdited }: Deletion): string =>
  isEdited ? `${reason}; its text differed from the shipped one` : reason;

const lostEdit = ({ isEdited }: Deletion): string =>
  isEdited ? '; adr sync deletes it, and its text differs from the shipped one' : '';

export function describeApplied(change: Change, deletionOf: DeletionOf): string {
  switch (change.kind) {
    case 'write':
      return change.why === 'missing'
        ? `wrote ${change.path}`
        : `replaced ${change.path} (its text differed from the shipped one)`;
    case 'config':
      return `updated the pack domains in ${change.path}`;
    case 'delete':
      return `deleted ${change.path} (${deletedBecause(deletionOf(change.path))})`;
    case 'unlink':
      return `removed ${change.path} (its ADR is gone or unscoped)`;
    case 'link':
      return `linked ${change.path} -> ${change.target} (${RELINKED[change.why]})`;
  }
}

export function describeDrift(change: Change, deletionOf: DeletionOf): string {
  switch (change.kind) {
    case 'write':
      return change.why === 'missing' ? `${change.path} is missing` : `${change.path} differs from the pack`;
    case 'config':
      return `${change.path} does not hold the pack domains`;
    case 'delete':
      return `${change.path} is retired and still present${lostEdit(deletionOf(change.path))}`;
    case 'unlink':
      return `${change.path} is a stale link`;
    case 'link':
      return `${change.path} ${LINK_PROBLEMS[change.why]}`;
  }
}

export const describeConflict = (conflict: Conflict): string =>
  `${conflict.path} is a file or folder, not a link; adr sync replaces only links. Move it away and run adr sync again.`;

export const describeUnreadable = ({ path, reason }: Unreadable): string =>
  `${path} cannot be read (${reason}). Nothing was changed. Repair it and run the command again.`;

const packSetting = (packs: readonly string[]): string =>
  `"adrPacks": [${packs.map((pack) => `"${pack}"`).join(', ')}]`;

export const describeUnchosen = (installed: readonly string[], requested: readonly string[]): string =>
  `${PROJECT_CONFIG} has no "adrPacks", but this project holds ADRs of ${installed.join(', ')}. Nothing was changed. Add ${packSetting([...requested, ...installed])} to keep them, or ${packSetting(requested)} to remove them.`;

export const describeRecorded = ({ path, packs }: ChoiceRecord): string =>
  `recorded the pack choice (${packs.join(', ')}) in ${path}`;

export const describeUnrecorded = ({ path, packs }: ChoiceRecord): string =>
  `${path} does not record the pack choice (${packs.join(', ')})`;
