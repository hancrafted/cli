import type { ChangeKind } from './change-kind.types.ts';
const escapeRegExp = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

const GLOB_PART: Record<string, string> = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*' };

export function globMatcher(glob: string): RegExp {
  const source = glob
    .split(/(\*\*\/|\*\*|\*)/)
    .map((part) => GLOB_PART[part] ?? escapeRegExp(part))
    .join('');
  return new RegExp(`^${source}$`);
}

export function changeKind(paths: readonly string[], documentFiles: readonly string[]): ChangeKind {
  const matchers = documentFiles.map(globMatcher);
  return { docsOnly: paths.length > 0 && paths.every((path) => matchers.some((matcher) => matcher.test(path))) };
}

export function touches(paths: readonly string[], globs: readonly string[]): boolean {
  const matchers = globs.map(globMatcher);
  return paths.some((path) => matchers.some((matcher) => matcher.test(path)));
}
