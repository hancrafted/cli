import { lockedSpecs } from '../apply/locked-specs.pure.ts';
import type { LockedState } from '../apply/locked-specs.types.ts';
import { installSpec, isDevDependency } from './devdeps.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Effect } from './effects.types.ts';
import { folderPath } from './skill-folder.pure.ts';
import type { SkillInstall } from './skill-install.types.ts';

interface Due {
  readonly entries: readonly Entry[];
  readonly prepare: readonly Effect[];
  readonly skills: SkillInstall;
  readonly labelsDue: boolean;
  readonly locked: LockedState;
}

export function effectsOf({ entries, prepare, skills, labelsDue, locked }: Due): Effect[] {
  const shipped = entries
    .filter(({ part, decision }) => isDevDependency(part) && (decision.do === 'create' || decision.do === 'replace'))
    .map(({ part }) => installSpec(part));
  const specs = lockedSpecs(shipped, locked);
  return [
    ...(skills.pruned.length > 0 ? [{ kind: 'prune', names: skills.pruned } as const] : []),
    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
    ...prepare,
    ...(skills.install ? [{ kind: 'skills', restored: skills.restored } as const] : []),
    ...(labelsDue ? [{ kind: 'labels' } as const] : []),
  ];
}

export function effectLine(effect: Effect): string {
  switch (effect.kind) {
    case 'prune':
      return `effect remove ${effect.names.map(folderPath).join(' ')}`;
    case 'npm':
      return `effect npm install --save-dev ${effect.specs.join(' ')}`;
    case 'skills':
      return 'effect skills experimental_install';
    case 'prepare':
      return 'effect npm run prepare';
    case 'labels':
      return 'effect labels ensure (gh)';
  }
}
