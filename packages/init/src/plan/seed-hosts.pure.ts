import { pathOf } from '../update/locator.pure.ts';
import type { Part } from '../update/part.types.ts';
import type { Action } from './plan.types.ts';

const targetOf = (action: Action): string | undefined =>
  action.kind === 'mergePackageJson' ? 'package.json' : 'path' in action ? action.path : undefined;

function seedOnlyFiles(actions: readonly Action[]): Set<string> {
  const edited = new Set(actions.filter((action) => action.kind !== 'writeFile').map(targetOf));
  return new Set(
    actions.flatMap((action) =>
      action.kind === 'writeFile' && !action.overwrite && !edited.has(action.path) ? [action.path] : [],
    ),
  );
}

export function withoutSeedHosted(
  parts: readonly Part[],
  actions: readonly Action[],
  { exists, written }: { exists: (path: string) => boolean; written: ReadonlyMap<string, string> },
): Part[] {
  const hosts = new Set([...seedOnlyFiles(actions)].filter(exists));
  return parts.filter(({ locator }) => {
    if (locator.kind === 'yaml') return !written.has(locator.pointer);
    return locator.kind === 'file' || locator.kind === 'skill' || !hosts.has(pathOf(locator));
  });
}
