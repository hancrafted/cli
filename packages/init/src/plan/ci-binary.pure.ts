import { posix, win32 } from 'node:path';

import type { CiBinary } from './plan.types.ts';

const KEYS = ['command', 'path'];

function locationProblem(path: string): string | undefined {
  if (path === '') return 'path must not be empty';
  if (posix.isAbsolute(path) || win32.isAbsolute(path)) return `path must be relative to the repo root, not ${path}`;
  if (path.split(/[\\/]/).includes('..')) return `path must not leave the repo root through "..": ${path}`;
  return undefined;
}

function filenameProblem(path: string): string | undefined {
  if (/[\\/]$/.test(path)) return `path must name a file, and ${path} is a directory`;
  if (path.split(/[\\/]/).at(-1) === '.') return `path must name a file, and ${path} is a directory`;
  return undefined;
}

function patternProblem(path: string): string | undefined {
  if (path.includes('${{')) return `path must not hold a "\${{" expression: ${path}`;
  if (/[*?[\]{}]/.test(path)) return `path must name one file, with none of * ? [ ] { } in it: ${path}`;
  return undefined;
}

const pathProblem = (path: string): string | undefined =>
  locationProblem(path) ?? filenameProblem(path) ?? patternProblem(path);

function commandProblem(command: string): string | undefined {
  if (command.trim() === '') return 'command must not be empty';
  if (/[\r\n]/.test(command)) return 'command must be one line';
  if (command.includes('${{')) return 'command must not hold a "${{" expression';
  return undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const prefixed = (problem: string): { problem: string } => ({ problem: `harness.config.json "ciBinary" ${problem}` });

function shapeProblem(value: unknown): string | undefined {
  if (!isRecord(value)) return 'must be an object with "command" and "path"';
  const unknown = Object.keys(value).filter((key) => !KEYS.includes(key));
  if (unknown.length > 0) return `names ${unknown.join(', ')}, which it does not know`;
  if (typeof value.command !== 'string' || typeof value.path !== 'string') return 'needs a string "command" and "path"';
  return undefined;
}

export function ciBinaryOf(value: unknown): { ciBinary: CiBinary } | { problem: string } | Record<string, never> {
  if (value === undefined || value === null) return {};
  const shape = shapeProblem(value);
  if (shape !== undefined) return prefixed(shape);
  const { command, path } = value as CiBinary;
  const problem = commandProblem(command) ?? pathProblem(path);
  return problem === undefined ? { ciBinary: { command, path } } : prefixed(problem);
}
