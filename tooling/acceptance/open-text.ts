const ANY_TEXT = '{{any}}';

const escaped = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

const matches = (line: string, expected: string): boolean =>
  new RegExp(`^${expected.split(ANY_TEXT).map(escaped).join('.*')}$`).test(line);

export function withOpenText(actual: string, expected: string): string {
  if (!expected.includes(ANY_TEXT)) return actual;
  const lines = expected.split('\n');
  return actual
    .split('\n')
    .map((line, index) => (lines[index] !== undefined && matches(line, lines[index]) ? lines[index] : line))
    .join('\n');
}

export function linesInAnyOrder(actual: string, expected: string): string {
  const open = expected.split('\n').toSorted((a, b) => Number(a.includes(ANY_TEXT)) - Number(b.includes(ANY_TEXT)));
  const left = actual.split('\n');
  for (const line of open) {
    const found = left.findIndex((candidate) => matches(candidate, line));
    if (found === -1) return actual;
    left.splice(found, 1);
  }
  return left.length === 0 ? expected : actual;
}
