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
  exists: (path: string) => boolean,
): Part[] {
  const hosts = new Set([...seedOnlyFiles(actions)].filter(exists));
  return parts.filter(
    ({ locator }) => locator.kind === 'file' || locator.kind === 'skill' || !hosts.has(pathOf(locator)),
  );
}
