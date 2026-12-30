import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Outcome,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const USAGE = /^usage: hancrafted markdown/;

export function repositoryWith(files: Readonly<Record<string, string>>): string {
  const root = temporaryFolder();
  writeFiles(root, files);
  return root;
}

export function markdown(cwd: string, args: readonly string[], input?: string): Outcome {
  return runHancrafted(['markdown', ...args], { cwd, ...(input === undefined ? {} : { input }) });
}

export function filesUnder(folder: string): Record<string, string> {
  const found = readdirSync(folder, { recursive: true, encoding: 'utf8' }).flatMap((path): [string, string][] => {
    const entry = lstatSync(join(folder, path));
    if (entry.isSymbolicLink()) return [[path, `-> ${readlinkSync(join(folder, path))}`]];
    return entry.isFile() ? [[path, readFileSync(join(folder, path), 'latin1')]] : [];
  });
  return Object.fromEntries(found);
}
