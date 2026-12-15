import type { ForceSpec } from './args.types.ts';
import { LOCK_FILE } from './locator.pure.ts';
import type { Part } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { agentPath, folderPath } from './skill-folder.pure.ts';
import type {
  FolderConflict,
  FolderStates,
  InstalledSkill,
  LockedSkill,
  LockedSkills,
  SkillInstall,
} from './skill-install.types.ts';

const REPLACING: ReadonlySet<string> = new Set(['create', 'replace']);

interface Skill {
  readonly name: string;
  readonly shipped: boolean;
  readonly decision: Entry['decision']['do'];
  readonly inLock: boolean;
  readonly repinned: boolean;
}

const inWrittenLock = ({ decision, current }: Entry): boolean =>
  REPLACING.has(decision.do) || (current !== undefined && decision.do !== 'delete');

function pinnedHash(text: string | undefined): unknown {
  try {
    return (JSON.parse(text ?? 'null') as { computedHash?: unknown } | null)?.computedHash;
  } catch {
    return undefined;
  }
}

const repinned = ({ part, decision, current }: Entry): boolean =>
  REPLACING.has(decision.do) && 'text' in part.shipped && pinnedHash(part.shipped.text) !== pinnedHash(current);

const skillsOf = (entries: readonly Entry[]): Skill[] =>
  entries.flatMap((entry) =>
    entry.part.locator.kind === 'skill'
      ? [
          {
            name: entry.part.locator.name,
            shipped: 'text' in entry.part.shipped,
            decision: entry.decision.do,
            inLock: inWrittenLock(entry),
            repinned: repinned(entry),
          },
        ]
      : [],
  );

function installDue(skills: readonly Skill[], states: FolderStates): boolean {
  return skills.some(
    ({ name, shipped, decision, inLock }) =>
      shipped &&
      (REPLACING.has(decision) || (decision !== 'conflict' && inLock && states.get(name)?.state === 'missing')),
  );
}

function restoredBy(skills: readonly Skill[], states: FolderStates): [string, InstalledSkill][] {
  const outOfLock = new Set(skills.filter(({ inLock }) => !inLock).map(({ name }) => name));
  const replaced = new Set(skills.filter(({ repinned }) => repinned).map(({ name }) => name));
  return [...states].filter(
    ([name, { state, synced }]) => !outOfLock.has(name) && (synced || replaced.has(name) || state !== 'tracked'),
  );
}

function canonicalConflict(name: string, { state, synced }: InstalledSkill): FolderConflict[] {
  if (state === 'unmigrated') return [{ path: LOCK_FILE, replacedBy: 'migration' }];
  if (state !== 'modified') return [];
  return [{ path: folderPath(name), replacedBy: synced ? 'link' : 'pinned' }];
}

const agentConflict = (name: string): FolderConflict => ({ path: agentPath(name), replacedBy: 'link' });

const forcedAway = (force: ForceSpec, { path, replacedBy }: FolderConflict): boolean =>
  replacedBy !== 'migration' && force.kind === 'named' && force.paths.includes(path);

function prunedOf(skills: readonly Skill[], states: FolderStates): string[] {
  const deleted = skills.filter(({ shipped, decision }) => !shipped && decision === 'delete').map(({ name }) => name);
  const staying = new Set([...states.keys()].filter((name) => !deleted.includes(name)).map(folderPath));
  return deleted.filter((name) => !staying.has(folderPath(name)));
}

export function skillInstall(entries: readonly Entry[], states: FolderStates, force: ForceSpec): SkillInstall {
  const skills = skillsOf(entries);
  const install = installDue(skills, states);
  const pruned = prunedOf(skills, states);
  const restored = install ? restoredBy(skills, states) : [];
  const emptied = [...states].filter(([name]) => pruned.includes(name));
  const found = [
    ...[...restored, ...emptied].flatMap(([name, skill]) => canonicalConflict(name, skill)),
    ...restored.filter(([, { agentEdited }]) => agentEdited).map(([name]) => agentConflict(name)),
  ];
  const unique = [...new Map(found.map((conflict) => [conflict.path, conflict])).values()];
  return { install, pruned, conflicts: unique.filter((conflict) => !forcedAway(force, conflict)) };
}

interface LockEntry {
  readonly name: string;
  readonly sourceType?: string;
  readonly computedHash?: string;
}

type Stored = Omit<LockEntry, 'name'>;

const lockedOf = (entry: LockEntry): [string, LockedSkill] => [
  entry.name,
  { hash: entry.computedHash, synced: entry.sourceType === 'node_modules' },
];

function shippedEntries(parts: readonly Part[]): LockEntry[] {
  return parts.flatMap(({ locator, shipped }) => {
    if (locator.kind !== 'skill') return [];
    const entry = 'text' in shipped ? (JSON.parse(shipped.text) as Stored) : {};
    return [{ ...entry, name: locator.name }];
  });
}

interface StoredLock {
  readonly version?: unknown;
  readonly skills?: Record<string, Stored>;
}

function parsedLock(text: string | undefined): StoredLock {
  try {
    const lock = JSON.parse(text ?? '{}') as StoredLock | null;
    return typeof lock === 'object' && lock !== null ? lock : {};
  } catch {
    return {};
  }
}

export function lockedSkills(text: string | undefined, parts: readonly Part[]): LockedSkills {
  const lock = parsedLock(text);
  const stored = typeof lock.skills === 'object' && lock.skills !== null ? lock.skills : {};
  const current = Object.entries(stored).map(([name, entry]) => ({ ...entry, name }));
  const shipped = shippedEntries(parts).filter(({ sourceType }) => sourceType !== 'node_modules');
  return { version1: lock.version === 1, skills: new Map([...shipped, ...current].map(lockedOf)) };
}
