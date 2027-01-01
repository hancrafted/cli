const PATTERN_TOKEN = /\*\*\/|\*\*|[*{},]|[.+?^$()|[\]\\]/g;

const TOKEN_SOURCE: Readonly<Record<string, string>> = {
  '**/': '(?:.*/)?',
  '**': '.*',
  '*': '[^/]*',
  '{': '(?:',
  '}': ')',
  ',': '|',
};

export const withoutDotSlash = (path: string): string => path.replace(/^(?:\.\/)+/, '');

function patternToRegExp(pattern: string): RegExp {
  const source = withoutDotSlash(pattern).replace(PATTERN_TOKEN, (token) => TOKEN_SOURCE[token] ?? `\\${token}`);
  return new RegExp(`^${source}$`);
}

export const matchesAny = (path: string, patterns: readonly string[]): boolean =>
  patterns.some((pattern) => patternToRegExp(pattern).test(path));
