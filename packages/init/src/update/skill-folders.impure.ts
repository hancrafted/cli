import { join, sep } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { folderPath, folderState } from './skill-folder.pure.ts';
import type { FolderState, Sha256, SkillFile } from './skill-folder.types.ts';

const EXCLUDED_FILES: ReadonlySet<string> = new Set(['metadata.json']);

const EXCLUDED_FOLDERS: ReadonlySet<string> = new Set(['.git', '__pycache__', '__pypackages__']);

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
    const kind = kindOf(context, path, listed);
    if (kind === 'directory') return EXCLUDED_FOLDERS.has(name) ? [] : walk(inner, path, `${prefix}${name}/`);
    if (kind !== 'file' || EXCLUDED_FILES.has(name)) return [];
    const bytes = context.fs.readBytes(path);
    return bytes === undefined ? [] : [[`${prefix}${name}`, bytes] as const];
  });
}

export function skillFiles(fs: Fs, folder: AbsolutePath): SkillFile[] | undefined {
  if (fs.kindOf(folder, true) !== 'directory') return undefined;
  const root = fs.realPath(folder) ?? folder;
  return walk({ fs, root, seen: new Set() }, folder, '');
}

export const folderStates = (
  { fs, cwd, sha256 }: { fs: Fs; cwd: AbsolutePath; sha256: Sha256 },
  hashes: ReadonlyMap<string, string | undefined>,
): Map<string, FolderState> =>
  new Map(
    [...hashes].map(([name, hash]) => [
      name,
      folderState(skillFiles(fs, join(cwd, folderPath(name)) as AbsolutePath), hash, sha256),
    ]),
  );
