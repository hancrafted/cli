import { CONFIG_FILE } from '../config/config-choices.pure.ts';
import type { ConfigEdit } from '../config/config-choices.types.ts';
import { editsOf } from '../config/config-edits.pure.ts';
import type { JsonValue } from '../plan/plan.types.ts';
import type { Decision } from './decide.types.ts';
import { isDevDependency } from './devdeps.pure.ts';
import type { Edits } from './edits.types.ts';
import { inject } from './inject.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Locator } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

const shippedText = ({ part, decision }: Entry): string | undefined =>
  decision.do === 'delete' || !('text' in part.shipped) ? undefined : part.shipped.text;

const isLink = ({ part }: Entry): boolean => part.locator.kind === 'link';

const written = (locator: Locator, fileText: string | undefined, text: string | undefined): string | undefined =>
  locator.kind === 'yaml' ? fileText : inject(locator, fileText, text);

function restoredLeft(text: string | undefined, group: readonly Entry[]): string | undefined {
  return group
    .filter(({ decision }) => decision.do === 'leave')
    .reduce((next, { part, current }) => written(part.locator, next, current), text);
}

function editedFile(group: readonly Entry[], before: string | undefined): string | undefined {
  const writing = group.filter(({ decision }) => WRITES.has(decision.do));
  const wroteFile = writing.some(({ part }) => part.locator.kind === 'file');
  const text = writing.reduce((next, entry) => written(entry.part.locator, next, shippedText(entry)), before);
  return wroteFile && before !== undefined ? restoredLeft(text, group) : text;
}

function groupedByPath(entries: readonly Entry[]): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries.filter((candidate) => !isLink(candidate) && !isDevDependency(candidate.part))) {
    const path = pathOf(entry.part.locator);
    const host = entry.part.locator.kind === 'file';
    groups.set(path, host ? [entry, ...(groups.get(path) ?? [])] : [...(groups.get(path) ?? []), entry]);
  }
  return groups;
}

const FORCED: Decision = { do: 'replace' };

export function forcedFileText(
  entry: Entry,
  entries: readonly Entry[],
  before: string | undefined,
): string | undefined {
  const path = pathOf(entry.part.locator);
  const group = (groupedByPath(entries).get(path) ?? []).map((member) =>
    member === entry ? { ...member, decision: FORCED } : member,
  );
  return editedFile(group, before);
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

export function configEditsIn(entries: readonly Entry[]): ConfigEdit[] {
  const written = entries.filter(({ decision }) => WRITES.has(decision.do));
  if (written.some(({ part }) => part.locator.kind === 'file' && part.locator.path === CONFIG_FILE)) return [];
  return written.flatMap((entry) => {
    const { locator } = entry.part;
    const text = shippedText(entry);
    return locator.kind !== 'yaml' || text === undefined
      ? []
      : editsOf({ pointer: locator.pointer, value: JSON.parse(text) as JsonValue });
  });
}
