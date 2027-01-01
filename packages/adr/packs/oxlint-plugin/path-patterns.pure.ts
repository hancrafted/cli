const PATTERN_TOKEN = /\*\*\/|\*\*|[*{},]|[.+?^$()|[\]\\]/g;

const TOKEN_SOURCE: Readonly<Record<string, string>> = {
  '**/': '(?:.*/)?',
  '**': '.*',
  '*': '[^/]*',
  '{': '(?:',
  '}': ')',
  ',': '|',
};

const ONE_GROUP = /\{[^{}]*\}/g;
const UNKNOWN_SYNTAX = /[?[\]\\{},]|[+@*]\(|^[!/]|(?:^|\/)\.\.(?:\/|$)|\/\//;
const NAMES_FILES = /[.*][^/]*$/;

export const withoutDotSlash = (path: string): string => path.replace(/^(?:\.\/)+/, '');

function patternToRegExp(pattern: string): RegExp {
  const source = withoutDotSlash(pattern).replace(PATTERN_TOKEN, (token) => TOKEN_SOURCE[token] ?? `\\${token}`);
  return new RegExp(`^${source}$`);
}

export const namesFiles = (pattern: string): boolean =>
  NAMES_FILES.test(pattern) && !UNKNOWN_SYNTAX.test(pattern.replace(ONE_GROUP, 'name'));

export const matchesAny = (path: string, patterns: readonly string[]): boolean =>
  patterns.some((pattern) => patternToRegExp(pattern).test(path));
