import { dirname, isAbsolute, join, sep } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import {
  agentPath,
  EXCLUDED_FILES,
  EXCLUDED_FOLDERS,
  folderPath,
  folderState,
  legacyFolderHash,
} from './skill-folder.pure.ts';
import type { Collation, FolderState, Sha256, SkillFile } from './skill-folder.types.ts';
import type { InstalledSkill, LockedSkill, LockedSkills } from './skill-install.types.ts';

interface Walk {
  readonly fs: Fs;
  readonly root: AbsolutePath;
  readonly seen: ReadonlySet<string>;
}

const inside = (root: string, target: string): boolean => target === root || target.startsWith(`${root}${sep}`);

function kindOf({ fs, root }: Walk, path: AbsolutePath, kind: string): string | undefined {
  if (kind !== 'symlink') return kind;
  const target = fs.realPath(path);
  return target !== undefined && inside(root, target) ? fs.kindOf(path, true) : undefined;
}

function walk(context: Walk, folder: AbsolutePath, prefix: string): SkillFile[] {
  const real = context.fs.realPath(folder) ?? folder;
  if (context.seen.has(real)) return [];
  const inner = { ...context, seen: new Set([...context.seen, real]) };
  return (context.fs.list(folder) ?? []).flatMap(({ name, kind: listed }) => {
    const path = join(folder, name) as AbsolutePath;
    const kind = EXCLUDED_FILES.has(name) ? undefined : kindOf(context, path, listed);
    if (kind === 'directory') return EXCLUDED_FOLDERS.has(name) ? [] : walk(inner, path, `${prefix}${name}/`);
    if (kind !== 'file') return [];
    const bytes = context.fs.readBytes(path);
    return bytes === undefined ? [] : [[`${prefix}${name}`, bytes] as const];
  });
}

function skillFiles(fs: Fs, folder: AbsolutePath): SkillFile[] | undefined {
  if (fs.kindOf(folder, true) !== 'directory') return undefined;
  const root = fs.realPath(folder) ?? folder;
  return walk({ fs, root, seen: new Set() }, folder, '');
}

const LEGACY_SKIPPED: ReadonlySet<string> = new Set(['.git', 'node_modules']);

interface Listed {
  readonly name: string;
  readonly kind: string;
}

function legacyEntry(fs: Fs, folder: AbsolutePath, { name, kind }: Listed): SkillFile[] | undefined {
  const path = join(folder, name) as AbsolutePath;
  if (kind === 'directory' && !LEGACY_SKIPPED.has(name)) {
    return legacyFiles(fs, path)?.map(([inner, bytes]) => [`${name}/${inner}`, bytes] as const);
  }
  if (kind !== 'file') return [];
  const bytes = fs.readBytes(path);
  return bytes === undefined ? undefined : [[name, bytes]];
}

function legacyFiles(fs: Fs, folder: AbsolutePath): SkillFile[] | undefined {
  const found = fs.list(folder)?.map((listed) => legacyEntry(fs, folder, listed));
  return found === undefined || found.includes(undefined) ? undefined : found.flatMap((files) => files ?? []);
}

interface Observing {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly sha256: Sha256;
  readonly collation: Collation;
}

function legacyState(
  { fs, sha256, collation }: Observing,
  folder: AbsolutePath,
  hash: string | undefined,
): FolderState {
  const files = legacyFiles(fs, folder);
  if (hash === undefined || hash === '' || files === undefined) return 'modified';
  return legacyFolderHash(files, sha256, collation) === hash ? 'tracked' : 'modified';
}

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function canonicalState(observing: Observing, name: string, locked: LockedSkill & { version1: boolean }): FolderState {
  const { fs, cwd, sha256 } = observing;
  const folder = at(cwd, folderPath(name));
  if (locked.synced && fs.kindOf(folder, false) === 'symlink') return 'tracked';
  const files = skillFiles(fs, folder);
  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) === undefined) {
    return files === undefined || files.length === 0 ? 'missing' : 'modified';
  }
  if (locked.version1) return legacyState(observing, folder, locked.hash);
  return folderState(files, locked.hash, sha256);
}

function agentEdited({ fs, cwd }: Observing, name: string): boolean {
  const agent = at(cwd, agentPath(name));
  const kind = fs.kindOf(agent, false);
  if (kind === undefined) return false;
  const target = kind === 'symlink' ? fs.readLink(agent) : undefined;
  if (target === undefined) return true;
  const canonical = at(cwd, folderPath(name));
  if ((isAbsolute(target) ? target : join(dirname(agent), target)) === canonical) return false;
  const real = fs.realPath(agent);
  return real === undefined || real !== fs.realPath(canonical);
}

function writtenState(observing: Observing, name: string, written: LockedSkills): FolderState | undefined {
  const locked = written.skills.get(name);
  return locked && canonicalState(observing, name, { ...locked, version1: written.version1 });
}

export const folderStates = (
  observing: Observing,
  current: LockedSkills,
  written: LockedSkills = current,
): Map<string, InstalledSkill> =>
  new Map(
    [...current.skills].map(([name, locked]) => {
      const state = canonicalState(observing, name, { ...locked, version1: current.version1 });
      return [
        name,
        {
          state,
          written: writtenState(observing, name, written) ?? state,
          synced: locked.synced,
          agentEdited: agentEdited(observing, name),
        },
      ];
    }),
  );
