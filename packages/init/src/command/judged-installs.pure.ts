import type { Action } from '../plan/plan.types.ts';
import { dependencyName, isDevDependency, specName } from '../update/devdeps.pure.ts';
import type { Entry } from '../update/reconcile.types.ts';

const ADDS: ReadonlySet<string> = new Set(['create', 'replace']);

export function judgedInstalls(actions: readonly Action[], entries: readonly Entry[]): Action[] {
  const added = new Set(
    entries
      .filter(({ part, decision }) => isDevDependency(part) && ADDS.has(decision.do))
      .map(({ part }) => dependencyName(part)),
  );
  return actions.flatMap((action): Action[] => {
    if (action.kind !== 'installDeps') return [action];
    const dev = action.dev.filter((spec) => added.has(specName(spec)));
    return dev.length === 0 ? [] : [{ ...action, dev }];
  });
}
