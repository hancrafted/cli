import { isRecord } from '../catalog/guards.pure.ts';
import { ADRS_TARGET, CONFIG_PATH, linkPathOf, RULES_FOLDER } from './desire.pure.ts';
import { retiredAdrFiles } from './retire.pure.ts';
import type { Change, Conflict, Desired, Observed, SyncPlan } from './sync.types.ts';

function writes(desired: Desired, observed: Observed): Change[] {
  const owned = desired.files.flatMap(({ path, text }): Change[] => {
    const current = observed.texts[path];
    if (current === text) return [];
    return [{ kind: 'write', path, text, why: current === undefined ? 'missing' : 'differs' }];
  });
  const seeded = desired.seeds
    .filter(({ path }) => observed.texts[path] === undefined)
    .map(({ path, text }): Change => ({ kind: 'write', path, text, why: 'missing' }));
  return [...owned, ...seeded];
}

function registration(desired: Desired, observed: Observed): Change[] {
  const existing = isRecord(observed.config?.domains) ? observed.config.domains : {};
  const stale = Object.entries(desired.domains).some(([name, prefix]) => existing[name] !== prefix);
  if (!stale) return [];
  const merged = { ...observed.config, domains: { ...existing, ...desired.domains } };
  return [{ kind: 'config', path: CONFIG_PATH, text: `${JSON.stringify(merged, null, 2)}\n` }];
}

function unlinks(desired: Desired, observed: Observed, retired: readonly string[]): Change[] {
  const stale = new Set([...retired.filter((file) => file.endsWith('.md')).map(linkPathOf), ...desired.unscopedLinks]);
  const wanted = new Set(desired.links.map((link) => link.path));
  return observed.ruleLinks
    .map((name) => `${RULES_FOLDER}/${name}`)
    .filter((path) => stale.has(path) && !wanted.has(path))
    .map((path): Change => ({ kind: 'unlink', path }));
}

function links(desired: Desired, observed: Observed): Change[] {
  return desired.links.flatMap(({ path, target }): Change[] => {
    const state = observed.links[path] ?? 'missing';
    return state === 'ok' || state === 'other' ? [] : [{ kind: 'link', path, target, why: state }];
  });
}

function conflicts(desired: Desired, observed: Observed): Conflict[] {
  return desired.links.filter(({ path }) => observed.links[path] === 'other').map(({ path }) => ({ path }));
}

export function planSync(desired: Desired, observed: Observed): SyncPlan {
  const retired = retiredAdrFiles(observed.adrFolder, desired.retire);
  return {
    changes: [
      ...retired.map((file): Change => ({ kind: 'delete', path: `${ADRS_TARGET}/${file}` })),
      ...writes(desired, observed),
      ...registration(desired, observed),
      ...unlinks(desired, observed, retired),
      ...links(desired, observed),
    ],
    conflicts: conflicts(desired, observed),
  };
}
