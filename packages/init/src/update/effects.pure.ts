import { installSpec, isDevDependency } from './devdeps.pure.ts';
import type { Digest } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { skillInstallDue, skillsReplaced } from './reconcile.pure.ts';
import type { Effect } from './effects.types.ts';
import { SKILLS_FOLDER } from './tree.pure.ts';

interface Due {
  readonly entries: readonly Entry[];
  readonly trees: ReadonlyMap<string, Digest | undefined>;
  readonly labelsDue: boolean;
}

const writing = ({ decision }: Entry, wanted: readonly string[]): boolean => wanted.includes(decision.do);

export function effectsOf({ entries, trees, labelsDue }: Due): Effect[] {
  const pruned = entries
    .filter((entry) => entry.part.locator.kind === 'skill' && writing(entry, ['delete']))
    .map(({ part }) => (part.locator.kind === 'skill' ? part.locator.name : ''));
  const specs = entries
    .filter((entry) => isDevDependency(entry.part) && writing(entry, ['create', 'replace']))
    .map(({ part }) => installSpec(part));
  const shipped = entries.some(({ part }) => part.locator.kind === 'skill' && 'text' in part.shipped);
  return [
    ...(pruned.length > 0 ? [{ kind: 'prune', names: pruned } as const] : []),
    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
    ...(shipped && skillInstallDue(entries, trees)
      ? [{ kind: 'skills', force: skillsReplaced(entries) } as const]
      : []),
    ...(labelsDue ? [{ kind: 'labels' } as const] : []),
  ];
}

export function effectLine(effect: Effect): string {
  switch (effect.kind) {
    case 'prune':
      return `effect remove ${effect.names.map((name) => `${SKILLS_FOLDER}/${name}`).join(' ')}`;
    case 'npm':
      return `effect npm install --save-dev ${effect.specs.join(' ')}`;
    case 'skills':
      return `effect skills experimental_install${effect.force ? ' --force' : ''}`;
    case 'labels':
      return 'effect labels ensure (gh)';
  }
}
