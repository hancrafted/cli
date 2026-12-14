import { inject } from './inject.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Edits } from './edits.types.ts';
import type { Entry } from './reconcile.types.ts';

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

const shippedText = ({ part, decision }: Entry): string | undefined =>
  decision.do === 'delete' || !('text' in part.shipped) ? undefined : part.shipped.text;

const isLink = ({ part }: Entry): boolean => part.locator.kind === 'link';

function restoredLeft(text: string | undefined, group: readonly Entry[]): string | undefined {
  return group
    .filter(({ decision, current }) => decision.do === 'leave' && current !== undefined)
    .reduce((next, { part, current }) => inject(part.locator, next, current), text);
}

function editedFile(group: readonly Entry[], before: string | undefined): string | undefined {
  const writing = group.filter(({ decision }) => WRITES.has(decision.do));
  const wroteFile = writing.some(({ part }) => part.locator.kind === 'file');
  const written = writing.reduce((text, entry) => inject(entry.part.locator, text, shippedText(entry)), before);
  return wroteFile ? restoredLeft(written, group) : written;
}

function groupedByPath(entries: readonly Entry[]): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries.filter((candidate) => !isLink(candidate))) {
    const path = pathOf(entry.part.locator);
    const host = entry.part.locator.kind === 'file';
    groups.set(path, host ? [entry, ...(groups.get(path) ?? [])] : [...(groups.get(path) ?? []), entry]);
  }
  return groups;
}

export function planEdits(entries: readonly Entry[], textOf: (path: string) => string | undefined): Edits {
  const files = new Map<string, string | undefined>();
  for (const [path, group] of groupedByPath(entries)) {
    if (!group.some(({ decision }) => WRITES.has(decision.do))) continue;
    const before = textOf(path);
    const after = editedFile(group, before);
    if (after !== before) files.set(path, after);
  }
  const links = new Map(
    entries
      .filter((entry) => isLink(entry) && WRITES.has(entry.decision.do))
      .map((entry) => [pathOf(entry.part.locator), shippedText(entry)] as const),
  );
  return { files, links };
}
