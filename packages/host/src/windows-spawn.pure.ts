import type { ProcessEnvironment } from '@hancrafted/kernel';

const NEEDS_QUOTES = /[\s&|<>()^"]/;
const WINDOWS_EXECUTABLE_SUFFIXES: readonly string[] = ['.cmd', '.exe'];

function quote(argument: string): string {
  return NEEDS_QUOTES.test(argument) ? `"${argument.replaceAll('"', '\\"')}"` : argument;
}

export function shellCommandLine(command: string, args: readonly string[]): string {
  return [command, ...args].map(quote).join(' ');
}

export function toolFileNames(tool: string, platform: string): readonly string[] {
  return platform === 'win32' ? WINDOWS_EXECUTABLE_SUFFIXES.map((suffix) => `${tool}${suffix}`) : [tool];
}

export function collapseCaseVariants(environment: ProcessEnvironment): ProcessEnvironment {
  const latest = new Map<string, [string, string]>();
  for (const [name, value] of Object.entries(environment)) latest.set(name.toUpperCase(), [name, value]);
  return Object.fromEntries(latest.values()) as ProcessEnvironment;
}
