import type { Route } from './dispatch.types.ts';
import type { Command } from '@hancrafted/kernel';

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
  if (name === undefined) return { kind: 'usage', asked: false };
  if (name === '--help' || name === '-h') return { kind: 'usage', asked: true };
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

const ISSUES = 'https://github.com/hancrafted/cli/issues';

export function unexpectedErrorText(error: unknown): string {
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
  const advice = `Fix the cause and run the command again. If hancrafted is the cause, report it at ${ISSUES} with these lines.`;
  return `hancrafted: unexpected error: ${message}\n${advice}\n${stack === undefined ? '' : `${stack}\n`}`;
}
