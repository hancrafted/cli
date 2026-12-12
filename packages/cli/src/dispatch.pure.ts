import type { Command } from '@hancrafted/kernel';

export type Route =
  | { readonly kind: 'usage' }
  | { readonly kind: 'run'; readonly name: string; readonly argv: readonly string[] };

type Listed = Pick<Command, 'name' | 'summary'>;

export function route(argv: readonly string[]): Route {
  const [name, ...rest] = argv;
  if (name === undefined || name === '--help' || name === '-h') return { kind: 'usage' };
  return { kind: 'run', name, argv: rest };
}

export function usageText(commands: readonly Listed[]): string {
  const width = Math.max(...commands.map((command) => command.name.length));
  const lines = commands.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`);
  return ['Usage: hancrafted <command> [flags]', '', 'Commands:', ...lines, ''].join('\n');
}

export function unknownCommandText(name: string, commands: readonly Listed[]): string {
  return `hancrafted: unknown command '${name}'\n\n${usageText(commands)}`;
}
