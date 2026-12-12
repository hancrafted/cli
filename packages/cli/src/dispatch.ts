import type { Command, Termination } from './command.types.ts';
import { markdown } from './markdown.ts';

const COMMANDS: readonly Command[] = [markdown];

function usage(): string {
  const width = Math.max(...COMMANDS.map((command) => command.name.length));
  const lines = COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`);
  return ['Usage: hancrafted <command> [flags]', '', 'Commands:', ...lines, ''].join('\n');
}

export async function dispatch(argv: readonly string[]): Promise<Termination> {
  const [name, ...rest] = argv;
  if (name === undefined || name === '--help' || name === '-h') return { stdout: usage(), stderr: '', code: 0 };
  const command = COMMANDS.find((candidate) => candidate.name === name);
  if (command === undefined) return { stdout: '', stderr: `hancrafted: unknown command '${name}'\n\n${usage()}`, code: 2 };
  return command.run(rest);
}
