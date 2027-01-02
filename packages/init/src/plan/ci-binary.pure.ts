import { posix, win32 } from 'node:path';

function locationProblem(path: string): string | undefined {
  if (path === '') return 'must be the path of a file, such as dist/app';
  if (posix.isAbsolute(path) || win32.isAbsolute(path)) return `"${path}" is absolute; name a path of the project`;
  if (path.split(/[\\/]/).includes('..')) return `"${path}" leaves the project through ..; name a path inside it`;
  return undefined;
}

function filenameProblem(path: string): string | undefined {
  const isFolder = /[\\/]$/.test(path) || path.split(/[\\/]/).at(-1) === '.';
  return isFolder ? `"${path}" is a folder; name the file` : undefined;
}

function patternProblem(path: string): string | undefined {
  if (path.includes('${{')) return `"${path}" holds a \${{ expression; write the path out`;
  if (/[*?[\]{}]/.test(path)) return `"${path}" must name one file, with none of * ? [ ] { } in it`;
  return undefined;
}

export const pathProblem = (path: string): string | undefined =>
  locationProblem(path) ?? filenameProblem(path) ?? patternProblem(path);

export function commandProblem(command: string): string | undefined {
  if (command.trim() === '') return 'must be a command, such as npm run build';
  if (/[\r\n]/.test(command)) return 'must be one line';
  if (command.includes('${{')) return 'must not hold a ${{ expression; write the command out';
  return undefined;
}
