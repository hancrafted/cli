import { join } from 'node:path';
import type { AbsolutePath, EntryKind, Fs } from '@hancrafted/kernel';
import type { Digester } from './digest.types.ts';
import type { Digest } from './part.types.ts';
import { SKILLS_FOLDER, treeDigest } from './tree.pure.ts';
import type { TreeFile } from './tree.types.ts';

interface Reader {
  readonly fs: Fs;
  readonly root: AbsolutePath;
}

function leaf({ fs, root }: Reader, relative: string, kind: EntryKind): TreeFile[] {
  const absolute = join(root, relative) as AbsolutePath;
  if (kind === 'symlink') return [[relative, `-> ${fs.readLink(absolute) ?? ''}`]];
  if (kind !== 'file') return [];
  const read = fs.read(absolute);
  return [[relative, read.kind === 'text' ? read.text : `(unreadable ${relative})`]];
}

function collect(reader: Reader, folder: string): TreeFile[] {
  const entries = reader.fs.list(join(reader.root, folder) as AbsolutePath) ?? [];
  return entries.flatMap(({ name, kind }) => {
    const relative = folder === '' ? name : `${folder}/${name}`;
    return kind === 'directory' ? collect(reader, relative) : leaf(reader, relative, kind);
  });
}

function skillTree(context: { fs: Fs; cwd: AbsolutePath }, name: string, digest: Digester): Digest | undefined {
  const root = join(context.cwd, SKILLS_FOLDER, name) as AbsolutePath;
  if (context.fs.kindOf(root, false) !== 'directory') return undefined;
  return treeDigest(collect({ fs: context.fs, root }, ''), digest);
}

export const skillTrees = (
  context: { fs: Fs; cwd: AbsolutePath },
  names: readonly string[],
  digest: Digester,
): Map<string, Digest | undefined> => new Map(names.map((name) => [name, skillTree(context, name, digest)]));
