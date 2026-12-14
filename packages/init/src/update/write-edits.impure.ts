import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { removeStep, symlinkStep, writeStep } from '../apply/apply-files.impure.ts';
import type { ApplyContext } from '../apply/session.types.ts';
import type { Action } from '../plan/plan.types.ts';
import type { Edits } from './edits.types.ts';
import { MANIFEST_PATH } from './manifest.pure.ts';

export function actionsOf({ files, links }: Edits, manifestText: string): Action[] {
  const written = [...files, [MANIFEST_PATH, manifestText] as const];
  return [
    ...written.flatMap(([path, contents]): Action[] =>
      contents === undefined ? [] : [{ kind: 'writeFile', path, contents, overwrite: true }],
    ),
    ...[...files].flatMap(([path, contents]): Action[] => (contents === undefined ? [{ kind: 'remove', path }] : [])),
    ...[...links.keys()].map((path): Action => ({ kind: 'remove', path })),
    ...[...links].flatMap(([path, target]): Action[] =>
      target === undefined ? [] : [{ kind: 'symlink', path, target }],
    ),
  ];
}

function pruneEmptyFolders(fs: Fs, cwd: AbsolutePath, paths: readonly string[]): void {
  for (const path of paths) {
    for (let folder = join(path, '..'); folder !== '.'; folder = join(folder, '..')) {
      const absolute = join(cwd, folder) as AbsolutePath;
      if ((fs.list(absolute)?.length ?? 1) > 0) break;
      fs.remove(absolute);
    }
  }
}

const isManifest = (action: Action): boolean => action.kind === 'writeFile' && action.path === MANIFEST_PATH;

function guarded(context: ApplyContext): void {
  if (context.interrupted()) throw new Error('stopped before the update finished');
}

export function writeEdits(actions: readonly Action[], context: ApplyContext): void {
  const rest = actions.filter((action) => !isManifest(action));
  const removed = rest.flatMap((action) => (action.kind === 'remove' ? [action.path] : []));
  writeStep(rest, context);
  removeStep(rest, context);
  pruneEmptyFolders(context.ports.fs, context.cwd, removed);
  symlinkStep(rest, context);
  guarded(context);
  writeStep(actions.filter(isManifest), context);
}
