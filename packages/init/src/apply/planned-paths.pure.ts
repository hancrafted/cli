import type { Action } from '../plan/plan.types.ts';

type PathsOf = { [K in Action['kind']]: (action: Extract<Action, { kind: K }>) => string[] };

const PATHS_OF: PathsOf = {
  writeFile: (action) => [action.path],
  appendLines: (action) => [action.path],
  mergeJson: (action) => [action.path],
  managedBlock: (action) => [action.path],
  symlink: (action) => [action.path],
  remove: (action) => [action.path],
  mergePackageJson: () => ['package.json'],
  runCommand: (action) => action.writes ?? [],
  normalizeLineEndings: (action) => [action.dir],
  installDeps: () => [],
  ensureLabels: () => [],
  notice: () => [],
  handOff: () => [],
};

const pathsOf = (action: Action): string[] => (PATHS_OF[action.kind] as (action: Action) => string[])(action);

function withFolders(path: string): string[] {
  const parts = path.split('/');
  return parts.map((_, index) => parts.slice(0, index + 1).join('/'));
}

export function plannedPaths(actions: readonly Action[]): string[] {
  const paths = ['package.json', ...actions.flatMap(pathsOf)].flatMap(withFolders);
  return [...new Set(paths)].sort();
}
