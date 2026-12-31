type Lengths = readonly (readonly number[])[];

export interface Difference {
  readonly shared: number;
  readonly text: string;
}

const linesOf = (text: string): string[] => text.split('\n').slice(0, text.endsWith('\n') ? -1 : undefined);

function sharedLengths(left: readonly string[], right: readonly string[]): Lengths {
  const lengths = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let row = left.length - 1; row >= 0; row -= 1)
    for (let column = right.length - 1; column >= 0; column -= 1)
      lengths[row][column] =
        left[row] === right[column]
          ? lengths[row + 1][column + 1] + 1
          : Math.max(lengths[row + 1][column], lengths[row][column + 1]);
  return lengths;
}

function markedLines(left: readonly string[], right: readonly string[], lengths: Lengths): string[] {
  const marked: string[] = [];
  let column = 0;
  for (const [row, line] of left.entries()) {
    while (lengths[row][column] === lengths[row][column + 1] && lengths[row][column] > lengths[row + 1][column])
      marked.push(`+ ${right[column++]}\n`);
    const isLeftOut = lengths[row][column] === lengths[row + 1][column];
    marked.push(`${isLeftOut ? '-' : ' '} ${line}\n`);
    if (!isLeftOut) column += 1;
  }
  return [...marked, ...right.slice(column).map((line) => `+ ${line}\n`)];
}

const isShared = (line: string | undefined): boolean => line === undefined || line.startsWith(' ');

export function lineDifference(approved: string, actual: string): Difference {
  const [left, right] = [linesOf(approved), linesOf(actual)];
  const lengths = sharedLengths(left, right);
  const lines = markedLines(left, right, lengths);
  const shown = lines.filter((line, index) => !isShared(line) || !isShared(lines[index + 1]));
  return { shared: lengths[0][0] / Math.max(left.length, right.length, 1), text: shown.join('') };
}
