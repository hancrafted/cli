import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { afterAll } from 'vitest';
import { type Tree, treeOf } from '../../../../tooling/acceptance/layers.ts';

interface KeptProject {
  readonly folder: string;
  readonly tree: Tree;
}

const keptProjects = new Map<string, KeptProject>();

function changedProjects(): string[] {
  const changed = [...keptProjects].filter(([, { folder, tree }]) => !isDeepStrictEqual(treeOf(folder), tree));
  return changed.map(([path]) => path);
}

afterAll(() => {
  const changed = changedProjects();
  for (const { folder } of keptProjects.values()) rmSync(folder, { recursive: true, force: true });
  if (changed.length > 0) throw new Error(`a case wrote into the project that other cases copy: ${changed.join()}`);
});

export function keptProject(path: string, make: () => string): string {
  const kept = keptProjects.get(path);
  if (kept !== undefined) return kept.folder;
  const project = make();
  const folder = mkdtempSync(join(tmpdir(), 'hancrafted-acceptance-kept-'));
  cpSync(project, folder, { recursive: true, verbatimSymlinks: true });
  keptProjects.set(path, { folder, tree: treeOf(folder) });
  return folder;
}
