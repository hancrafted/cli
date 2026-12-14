import { mkdirSync, readdirSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { delimiter, join } from 'node:path';

export const STALE_PREFIX = 'adopter-eval-';
const EXCERPT_CHARACTERS = 600;

export const GIT_IDENTITY = [
  '-c',
  'user.name=adopter',
  '-c',
  'user.email=adopter@localhost',
  '-c',
  'core.hooksPath=/dev/null',
];

export const GIT_ISOLATION: Readonly<Record<string, string>> = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

export function scrubbedPath(
  pathVariable: string,
  nodeFolder: string,
  holdsPromptfoo: (folder: string) => boolean,
): string {
  const kept = pathVariable.split(delimiter).filter((folder) => folder !== '' && !holdsPromptfoo(folder));
  return [nodeFolder, ...kept].join(delimiter);
}

export function linkNode(folder: string): void {
  mkdirSync(folder);
  symlinkSync(process.execPath, join(folder, 'node'));
}

export function sweepStale(tmp: string, now: number, maxAgeMilliseconds: number): string[] {
  let names: string[];
  try {
    names = readdirSync(tmp);
  } catch {
    return [];
  }
  const stale = names
    .filter((name) => name.startsWith(STALE_PREFIX))
    .map((name) => join(tmp, name))
    .filter((folder) => now - statSync(folder).mtimeMs > maxAgeMilliseconds);
  for (const folder of stale) rmSync(folder, { recursive: true, force: true });
  return stale;
}

export const excerpt = (text: string): string => text.trim().slice(-EXCERPT_CHARACTERS);
