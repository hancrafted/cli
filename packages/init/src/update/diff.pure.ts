const CONTEXT_LINES = 3;

const LARGEST_TABLE = 4_000_000;

type Mark = ' ' | '-' | '+';

interface Row {
  readonly mark: Mark;
  readonly text: string;
}

const linesOf = (text: string): string[] => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));

function lengthsTable(from: readonly string[], to: readonly string[]): Uint32Array {
  const width = to.length + 1;
  const table = new Uint32Array((from.length + 1) * width);
  for (let row = from.length - 1; row >= 0; row -= 1) {
    for (let column = to.length - 1; column >= 0; column -= 1) {
      const same = from[row] === to[column];
      table[row * width + column] = same
        ? table[(row + 1) * width + column + 1] + 1
        : Math.max(table[(row + 1) * width + column], table[row * width + column + 1]);
    }
  }
  return table;
}

function walk(from: readonly string[], to: readonly string[]): Row[] {
  const width = to.length + 1;
  const table = lengthsTable(from, to);
  const rows: Row[] = [];
  let row = 0;
  let column = 0;
  while (row < from.length && column < to.length) {
    if (from[row] === to[column]) {
      rows.push({ mark: ' ', text: from[row] });
      row += 1;
      column += 1;
    } else if (table[(row + 1) * width + column] >= table[row * width + column + 1]) {
      rows.push({ mark: '-', text: from[row] });
      row += 1;
    } else {
      rows.push({ mark: '+', text: to[column] });
      column += 1;
    }
  }
  return [
    ...rows,
    ...from.slice(row).map((text): Row => ({ mark: '-', text })),
    ...to.slice(column).map((text): Row => ({ mark: '+', text })),
  ];
}

function rowsOf(from: readonly string[], to: readonly string[]): Row[] {
  if ((from.length + 1) * (to.length + 1) > LARGEST_TABLE) {
    return [...from.map((text): Row => ({ mark: '-', text })), ...to.map((text): Row => ({ mark: '+', text }))];
  }
  return walk(from, to);
}

function shown(rows: readonly Row[]): boolean[] {
  const keep = rows.map(() => false);
  rows.forEach((row, index) => {
    if (row.mark === ' ') return;
    for (let near = index - CONTEXT_LINES; near <= index + CONTEXT_LINES; near += 1) keep[near] = true;
  });
  return keep;
}

export function unifiedDiff(from: string, to: string): string[] {
  const rows = rowsOf(linesOf(from), linesOf(to));
  const keep = shown(rows);
  const lines: string[] = [];
  rows.forEach((row, index) => {
    if (keep[index]) lines.push(`${row.mark}${row.text}`);
    else if (keep[index - 1]) lines.push('...');
  });
  return lines;
}
