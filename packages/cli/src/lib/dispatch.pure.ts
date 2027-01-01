import type { Command } from '@hancrafted/kernel';

import type { Route } from './dispatch.types.ts';

type Listed = Pick<Command, 'name' | 'summary'>;

interface Row {
  readonly name: string;
  readonly summary: string;
}

const VERSION_TOKENS: readonly string[] = ['version', '--version', '-V'];
const VERSION_SUMMARY = 'Print the hancrafted version';
const OPTIONS: readonly Row[] = [
  { name: '-h, --help', summary: 'Show this help' },
  { name: '-V, --version', summary: VERSION_SUMMARY },
];

function columns(rows: readonly Row[]): string[] {
  const width = Math.max(...rows.map((row) => row.name.length));
  return rows.map((row) => `  ${row.name.padEnd(width)}  ${row.summary}`);
}

export function route(argv: readonly string[]): Route {
  const [name, ...rest] = argv;
  if (name === undefined || name === '--help' || name === '-h') return { kind: 'usage' };
  if (VERSION_TOKENS.includes(name)) return { kind: 'version' };
  return { kind: 'run', name, argv: rest };
}

export function usageText(commands: readonly Listed[]): string {
  const listed = [...commands, { name: 'version', summary: VERSION_SUMMARY }];
  return [
    'Usage: hancrafted <command> [flags]',
    '',
    'Commands:',
    ...columns(listed),
    '',
    'Options:',
    ...columns(OPTIONS),
    '',
  ].join('\n');
}

export function unknownCommandText(name: string, commands: readonly Listed[]): string {
  return `hancrafted: unknown command '${name}'\n\n${usageText(commands)}`;
}
