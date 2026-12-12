import type { EntryAction, EntryKind } from './tree-entry.types.ts';

const REFUSED_DIRECTORIES: readonly string[] = ['node_modules', '.git'];

const MARKDOWN_EXTENSION = '.md';

const DOT = '.';

export function walksInto(name: string): boolean {
  const refusedByName = REFUSED_DIRECTORIES.includes(name);
  if (refusedByName) return false;
  return !name.startsWith(DOT);
}

export function isMarkdownFile(name: string): boolean {
  if (name.startsWith(DOT)) return false;
  return name.endsWith(MARKDOWN_EXTENSION);
}

export function actionFor(kind: EntryKind, name: string): EntryAction {
  if (kind === 'file') return isMarkdownFile(name) ? 'collect' : 'ignore';
  if (kind === 'directory') return walksInto(name) ? 'descend' : 'ignore';
  return 'ignore';
}
