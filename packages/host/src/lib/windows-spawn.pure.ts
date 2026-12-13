import type { ProcessEnvironment } from '@hancrafted/kernel';

const CMD_METACHARACTERS = /[()[\]%!^"`<>&|;, *?\t]/g;
const NEEDS_QUOTES = /[()[\]%!^"`<>&|;, *?\s]/;
const WINDOWS_EXECUTABLE_SUFFIXES: readonly string[] = ['.cmd', '.exe'];

function cmdEscape(text: string): string {
  return text.replaceAll(CMD_METACHARACTERS, '^$&');
}

function msvcrtQuote(argument: string): string {
  const inner = argument.replaceAll(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1');
  return `"${inner}"`;
}

function argumentFor(argument: string): string {
  return argument === '' || NEEDS_QUOTES.test(argument) ? cmdEscape(msvcrtQuote(argument)) : argument;
}

export function shellCommandLine(command: string, args: readonly string[]): string {
  return [cmdEscape(command), ...args.map(argumentFor)].join(' ');
}

export function toolFileNames(tool: string, platform: string): readonly string[] {
  return platform === 'win32' ? WINDOWS_EXECUTABLE_SUFFIXES.map((suffix) => `${tool}${suffix}`) : [tool];
}

export function collapseCaseVariants(environment: ProcessEnvironment): ProcessEnvironment {
  const latest = new Map<string, [string, string]>();
  for (const [name, value] of Object.entries(environment)) latest.set(name.toUpperCase(), [name, value]);
  return Object.fromEntries(latest.values()) as ProcessEnvironment;
}
