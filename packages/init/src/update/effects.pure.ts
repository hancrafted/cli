import type { HooksPath } from '../detect/facts.types.ts';
import { installSpec, isDevDependency } from './devdeps.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Effect } from './effects.types.ts';
import { prepareDue } from './prepare.pure.ts';
import { folderPath } from './skill-folder.pure.ts';
import type { SkillInstall } from './skill-install.types.ts';

interface Due {
  readonly entries: readonly Entry[];
  readonly skills: SkillInstall;
  readonly labelsDue: boolean;
  readonly hooksPath: HooksPath | undefined;
}

export function effectsOf({ entries, skills, labelsDue, hooksPath }: Due): Effect[] {
  const specs = entries
    .filter(({ part, decision }) => isDevDependency(part) && (decision.do === 'create' || decision.do === 'replace'))
    .map(({ part }) => installSpec(part));
  return [
    ...(skills.pruned.length > 0 ? [{ kind: 'prune', names: skills.pruned } as const] : []),
    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
    ...(prepareDue(entries, hooksPath) ? [{ kind: 'prepare' } as const] : []),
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
