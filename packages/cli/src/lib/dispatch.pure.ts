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
  { name: '--root <dir>', summary: 'Work in this folder; needs --config' },
  { name: '--config <file>', summary: 'Read the settings from this file' },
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
  if (VERSION_TOKENS.includes(name)) return { kind: 'version', argv: rest };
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

export const callProblemText = (name: string, problem: string): string => `hancrafted ${name}: ${problem}\n`;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const lostOutputText = (error: unknown): string =>
  `hancrafted: the output could not be written in full: ${messageOf(error)}\n` +
  'The program that read it may have closed the pipe early. Run the command again with a reader that takes all of it, or send the output to a file.\n';

const ISSUES = 'https://github.com/hancrafted/cli/issues';

export function unexpectedErrorText(error: unknown): string {
  const stack = error instanceof Error ? error.stack : undefined;
  const advice = `Fix the cause and run the command again. If hancrafted is the cause, report it at ${ISSUES} with these lines.`;
  return `hancrafted: unexpected error: ${messageOf(error)}\n${advice}\n${stack === undefined ? '' : `${stack}\n`}`;
}
