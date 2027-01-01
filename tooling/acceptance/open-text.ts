const ANY_TEXT = '{{any}}';

const escaped = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

const matches = (line: string, expected: string): boolean =>
  new RegExp(`^${expected.split(ANY_TEXT).map(escaped).join('.*')}$`).test(line);

const openness = (line: string): number => (line === ANY_TEXT ? 2 : Number(line.includes(ANY_TEXT)));

export function withOpenText(actual: string, expected: string): string {
  if (!expected.includes(ANY_TEXT)) return actual;
  const lines = expected.split('\n');
  return actual
    .split('\n')
    .map((line, index) => (lines[index] !== undefined && matches(line, lines[index]) ? lines[index] : line))
    .join('\n');
}

const linesOf = (text: string): string[] => text.replace(/\n$/, '').split('\n');

export function linesInAnyOrder(actual: string, expected: string): string {
  if (actual.endsWith('\n') !== expected.endsWith('\n')) return actual;
  const mostExactFirst = linesOf(expected).toSorted((a, b) => openness(a) - openness(b) || b.length - a.length);
  const left = linesOf(actual);
  for (const line of mostExactFirst) {
    const found = left.findIndex((candidate) => matches(candidate, line));
    if (found === -1) return actual;
    left.splice(found, 1);
  }
  return left.length === 0 ? expected : actual;
}
