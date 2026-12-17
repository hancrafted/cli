import { isFolderPrepare } from '../integrations/husky.pure.ts';
import { installSpec, isDevDependency } from './devdeps.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Effect } from './effects.types.ts';
import { folderPath } from './skill-folder.pure.ts';
import type { SkillInstall } from './skill-install.types.ts';

interface Due {
  readonly entries: readonly Entry[];
  readonly skills: SkillInstall;
  readonly labelsDue: boolean;
}

const PREPARE_KEY = partKey({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/prepare' });

function folderPrepareChanged(entries: readonly Entry[]): boolean {
  return entries.some(
    ({ part, decision }) =>
      part.key === PREPARE_KEY &&
      (decision.do === 'create' || decision.do === 'replace') &&
      'text' in part.shipped &&
      isFolderPrepare(JSON.parse(part.shipped.text) as string),
  );
}

export function effectsOf({ entries, skills, labelsDue }: Due): Effect[] {
  const specs = entries
    .filter(({ part, decision }) => isDevDependency(part) && (decision.do === 'create' || decision.do === 'replace'))
    .map(({ part }) => installSpec(part));
  return [
    ...(skills.pruned.length > 0 ? [{ kind: 'prune', names: skills.pruned } as const] : []),
    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
    ...(folderPrepareChanged(entries) ? [{ kind: 'prepare' } as const] : []),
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
