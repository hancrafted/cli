import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const INSTALLED_PLUGIN = ['.archgate/oxlint-plugin/index.ts'];
const CONFIG_FILES = ['.oxlintrc.json', '.oxlintrc.jsonc'];

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

function nearestFolderWith(names: readonly string[], folder: string): string | undefined {
  if (names.some((name) => isFile(join(folder, name)))) return folder;
  const parent = dirname(folder);
  return parent === folder ? undefined : nearestFolderWith(names, parent);
}

export const repositoryRoot = (folder: string): string =>
  nearestFolderWith(INSTALLED_PLUGIN, folder) ?? nearestFolderWith(CONFIG_FILES, folder) ?? folder;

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
