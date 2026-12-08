import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isRecord } from './guards.pure.ts';
import type { Suite } from './types.ts';

const isCheck = (value: unknown): boolean =>
  isRecord(value) && typeof value.id === 'string' && typeof value.grader === 'function';

const isCase = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.phase === 'string' &&
  typeof value.source === 'string' &&
  Array.isArray(value.checks) &&
  value.checks.every(isCheck);

export const isSuite = (value: unknown): value is Suite =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.skill === 'string' &&
  Array.isArray(value.cases) &&
  value.cases.every(isCase);

async function directories(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(folder, entry.name))
    .sort();
}

async function loadSuite(file: string, root: string): Promise<Suite> {
  const module: unknown = await import(pathToFileURL(file).href).catch((error: unknown) => {
    throw new Error(
      `${path.relative(root, file)} failed to load: ${error instanceof Error ? error.message : String(error)}`,
    );
  });
  const suite = isRecord(module) ? module.default : undefined;
  if (!isSuite(suite)) throw new Error(`${path.relative(root, file)} must export a Suite as its default`);
  return suite;
}

export async function discoverSuites(root: string): Promise<Suite[]> {
  const suites: Suite[] = [];
  for (const skillFolder of await directories(root)) {
    for (const suiteFolder of await directories(skillFolder)) {
      const file = path.join(suiteFolder, 'suite.ts');
      if (existsSync(file)) suites.push(await loadSuite(file, root));
    }
  }
  return suites;
}
