import { mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { invoke, note } from './adopter-eval-process.ts';

export const PREVIOUS_COMMIT = '6ee864a6ba4b49221257de48490be0125d74b876';

const WORKSPACE_SCOPE = '@hancrafted';
const ARCHIVE = 'git archive "$1" | tar -x -C "$2"';
const ENTRY = 'packages/cli/src/main.ts';

export function layeredLinks(
  installed: readonly string[],
  workspaces: readonly string[],
  roots: { installed: string; previous: string },
): ReadonlyMap<string, string> {
  const links = new Map<string, string>();
  for (const name of installed) {
    if (name !== WORKSPACE_SCOPE) links.set(name, join(roots.installed, 'node_modules', name));
  }
  for (const name of workspaces) {
    links.set(`${WORKSPACE_SCOPE}/${name}`, join(roots.previous, 'packages', name));
  }
  return links;
}

function layerModules(previous: string): void {
  const installed = resolve('node_modules');
  const links = layeredLinks(readdirSync(installed), readdirSync(join(previous, 'packages')), {
    installed: resolve('.'),
    previous,
  });
  mkdirSync(join(previous, 'node_modules', WORKSPACE_SCOPE), { recursive: true });
  for (const [name, target] of links) symlinkSync(target, join(previous, 'node_modules', name));
}

export async function buildPrevious(parent: string, commit = PREVIOUS_COMMIT): Promise<string> {
  const previous = join(parent, 'previous');
  mkdirSync(previous);
  const archived = await invoke({ command: 'sh', args: ['-c', ARCHIVE, 'sh', commit, previous], cwd: resolve('.') });
  if (archived.code !== 0)
    throw new Error(note(`git archive ${commit} (a shallow clone lacks it: git fetch --unshallow)`, archived));
  layerModules(previous);
  const binary = join(parent, 'previous-hancrafted');
  const built = await invoke({
    command: 'bun',
    args: ['build', '--compile', ENTRY, '--outfile', binary],
    cwd: previous,
    timeoutMilliseconds: 300_000,
  });
  if (built.code !== 0) throw new Error(note(`bun build at ${commit}`, built));
  return binary;
}
