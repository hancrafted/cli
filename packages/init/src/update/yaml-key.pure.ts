const indentOf = (line: string): number => line.length - line.trimStart().length;

const isBelow = (line: string, indent: number): boolean =>
  line.trim() === '' || indentOf(line) > indent || (indentOf(line) === indent && line.trimStart().startsWith('- '));

interface Span {
  readonly from: number;
  readonly to: number;
}

function spanOf(lines: readonly string[], name: string, within: Span): Span | undefined {
  const first = lines.slice(within.from, within.to).find((line) => line.trim() !== '' && !/^\s*#/.test(line));
  const indent = first === undefined ? 0 : indentOf(first);
  const from = lines.findIndex(
    (line, at) =>
      at >= within.from && at < within.to && indentOf(line) === indent && line.trimStart().startsWith(`${name}:`),
  );
  if (from === -1) return undefined;
  let to = from + 1;
  while (to < within.to && isBelow(lines[to], indent)) to += 1;
  while (lines[to - 1].trim() === '') to -= 1;
  return { from, to };
}

export function withoutYamlKey(text: string, pointer: string): string {
  const lines = text.split('\n');
  const names = pointer.slice(1).split('/');
  let within: Span = { from: 0, to: lines.length };
  for (const [depth, name] of names.entries()) {
    const found = spanOf(lines, name, within);
    if (found === undefined) return text;
    within = depth === names.length - 1 ? found : { from: found.from + 1, to: found.to };
  }
  return [...lines.slice(0, within.from), ...lines.slice(within.to)].join('\n');
}
