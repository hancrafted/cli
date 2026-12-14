import type { Locator, PartKey, RelPath } from './part.types.ts';

export const LOCK_FILE = 'skills-lock.json' as RelPath;

export function relPath(text: string): RelPath {
  const segments = text.split('/');
  const clean = text !== '' && !text.startsWith('/') && !text.includes('\\');
  if (!clean || segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new Error(`"${text}" is not a repo-relative posix path`);
  }
  return text as RelPath;
}

export function pathOf(locator: Locator): RelPath {
  return locator.kind === 'skill' ? LOCK_FILE : locator.path;
}

const selectorOf = (locator: Locator): string => {
  switch (locator.kind) {
    case 'block':
      return `#${locator.name}`;
    case 'json':
      return `#${locator.pointer}`;
    case 'jsonItem':
      return `#${locator.pointer}=${locator.item}`;
    case 'line':
      return `#${locator.line}`;
    default:
      return '';
  }
};

export const partKey = (locator: Locator): PartKey =>
  `${locator.kind}:${locator.kind === 'skill' ? locator.name : locator.path}${selectorOf(locator)}` as PartKey;
