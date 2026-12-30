import { printable } from '../command/printable.pure.ts';
import { BY_HAND } from './rows.pure.ts';
import type { LeftOut } from '../score/score.types.ts';
import type { Printed, Row } from './list.types.ts';

const NOT_TRIAGED = 'not triaged';

const FORMULA = /^\s*[=+\-@＝＋－＠]|^\t/;

const header = (list: readonly string[]): readonly string[] => ['id', 'title', ...list, 'reason', 'next action'];

function cellsOf(row: Row, list: readonly string[]): readonly string[] {
  const { id, title } = row;
  if ('problem' in row) return [id, title, ...list.map(() => NOT_TRIAGED), row.problem, BY_HAND];
  return [id, title, ...list.map((name) => (row.values[name] ?? []).join(', ')), row.reason, row.next];
}

const tableCell = (text: string): string => printable(text).replaceAll('\\', '\\\\').replaceAll('|', '\\|');

const tableLine = (cells: readonly string[]): string => `| ${cells.map(tableCell).join(' | ')} |`;

const leftOutLines = (leftOut: readonly LeftOut[]): readonly string[] =>
  leftOut.length === 0
    ? []
    : ['', '## Left out', '', ...leftOut.map(({ id, reason }) => printable(`- ${id}: ${reason}`))];

export function tableText({ rows, leftOut }: Printed, list: readonly string[]): string {
  const lines = [
    tableLine(header(list)),
    tableLine(header(list).map(() => '---')),
    ...rows.map((row) => tableLine(cellsOf(row, list))),
    ...leftOutLines(leftOut),
  ];
  return `${lines.join('\n')}\n\nNothing was written to a tracker.\n`;
}

function csvCell(text: string): string {
  const shown = printable(text);
  const safe = FORMULA.test(shown) ? `'${shown}` : shown;
  return `"${safe.replaceAll('"', '""')}"`;
}

export const csvText = ({ rows }: Printed, list: readonly string[]): string =>
  [header(list), ...rows.map((row) => cellsOf(row, list))]
    .map((cells) => `${cells.map(csvCell).join(',')}\r\n`)
    .join('');

const clean = (_key: string, value: unknown): unknown => (typeof value === 'string' ? printable(value) : value);

export const jsonListText = ({ file, rows, leftOut }: Printed): string =>
  `${JSON.stringify({ result: file, rows, leftOut }, clean)}\n`;
