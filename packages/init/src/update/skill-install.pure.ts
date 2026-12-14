import type { ForceSpec } from './args.types.ts';
import type { Part } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { folderPath } from './skill-folder.pure.ts';
import type { FolderStates, SkillInstall } from './skill-install.types.ts';

const REPLACING: ReadonlySet<string> = new Set(['create', 'replace']);

interface Skill {
  readonly name: string;
  readonly shipped: boolean;
  readonly decision: Entry['decision']['do'];
}

const skillsOf = (entries: readonly Entry[]): Skill[] =>
  entries.flatMap(({ part, decision }) =>
    part.locator.kind === 'skill'
      ? [{ name: part.locator.name, shipped: 'text' in part.shipped, decision: decision.do }]
      : [],
  );

function installDue(skills: readonly Skill[], states: FolderStates): boolean {
  return skills.some(
    ({ name, shipped, decision }) =>
      shipped && (REPLACING.has(decision) || (decision !== 'conflict' && states.get(name) === 'missing')),
  );
}

const forced = (force: ForceSpec): readonly string[] => (force.kind === 'named' ? force.paths : []);

export function skillInstall(entries: readonly Entry[], states: FolderStates, force: ForceSpec): SkillInstall {
  const skills = skillsOf(entries);
  const install = installDue(skills, states);
  const pruned = skills.filter(({ shipped, decision }) => !shipped && decision === 'delete').map(({ name }) => name);
  const reached = install ? [...states.keys()] : pruned;
  const conflicts = [...new Set(reached)]
    .filter((name) => states.get(name) === 'modified')
    .map(folderPath)
    .filter((path) => !forced(force).includes(path));
  return { install, pruned, conflicts };
}

const hashOf = (entry: LockEntry): [string, string | undefined][] =>
  entry.sourceType === 'node_modules' ? [] : [[entry.name, entry.computedHash]];

function shippedEntries(parts: readonly Part[]): LockEntry[] {
  return parts.flatMap(({ locator, shipped }) => {
    if (locator.kind !== 'skill') return [];
    const entry = 'text' in shipped ? (JSON.parse(shipped.text) as Stored) : {};
    return [{ ...entry, name: locator.name }];
  });
}

export function lockHashes(text: string | undefined, parts: readonly Part[]): Map<string, string | undefined> {
  const current = Object.entries(parsedSkills(text)).map(([name, entry]) => ({ ...entry, name }));
  return new Map([...shippedEntries(parts).flatMap(hashOf), ...current.flatMap(hashOf)]);
}

interface LockEntry {
  readonly name: string;
  readonly sourceType?: string;
  readonly computedHash?: string;
}

type Stored = Omit<LockEntry, 'name'>;

function parsedSkills(text: string | undefined): Readonly<Record<string, Stored>> {
  try {
    const lock = JSON.parse(text ?? '{}') as { skills?: Record<string, Stored> };
    return typeof lock.skills === 'object' && lock.skills !== null ? lock.skills : {};
  } catch {
    return {};
  }
}
