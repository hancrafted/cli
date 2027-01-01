import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const CONFIG_FILES = ['.oxlintrc.json', '.oxlintrc.jsonc'];

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

export function repositoryRoot(folder: string): string {
  let current = folder;
  while (!CONFIG_FILES.some((name) => isFile(join(current, name)))) {
    const parent = dirname(current);
    if (parent === current) return folder;
    current = parent;
  }
  return current;
}

export const repositoryPath = (root: string, file: string): string => relative(root, file).split(sep).join('/');

const leavesRepository = (path: string): boolean => path.startsWith('/') || path.split('/').includes('..');

export function readRepositoryFile(root: string, path: string): string | undefined {
  const file = join(root, path);
  return !leavesRepository(path) && isFile(file) ? readFileSync(file, 'utf8') : undefined;
}

export function namesIn(root: string, folder: string): readonly string[] {
  const path = join(root, folder);
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(path) : [];
}
