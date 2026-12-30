import { isAbsolute, join, relative } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { committedFiles, folded, heldIn } from './answer-key.pure.ts';
import type { AnswerKey } from './answer-key.types.ts';

export const SET_FOLDER = 'evals/issue/labels';

interface Copied {
  readonly cwd: AbsolutePath;
  readonly folder: AbsolutePath;
  readonly keyFile: string;
  readonly commit: string;
}

type GitPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

async function git({ proc, machine }: GitPorts, cwd: AbsolutePath, args: readonly string[]): Promise<string> {
  const environment = machine.baseEnvironment({}, (name) => name.startsWith('GIT_'));
  const result = await proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  if (result.code === 0) return result.stdout;
  throw new Error(`cannot search the commit of the set for the answer key: ${result.stderr.trim()}`);
}

function placeOf({ fs }: GitPorts, top: string, folder: AbsolutePath): Omit<AnswerKey, 'blob'> {
  const real = fs.realPath(folder) ?? folder;
  const inside = relative(folded(fs.realPath(top as AbsolutePath) ?? top), folded(real));
  if (inside.startsWith('..') || isAbsolute(inside)) return { folders: [SET_FOLDER], outside: real };
  return { folders: [SET_FOLDER, inside] };
}

function refuseLink({ fs }: GitPorts, folder: AbsolutePath): void {
  const link = fs.list(folder)?.find(({ kind }) => kind === 'symlink');
  if (link === undefined) return;
  throw new Error(`${join(folder, link.name)} is a link, and the commit could hold the file that it leads to`);
}

export async function refuseAnswerKey(ports: GitPorts, { cwd, folder, keyFile, commit }: Copied): Promise<void> {
  refuseLink(ports, folder);
  const top = await git(ports, cwd, ['rev-parse', '--show-toplevel']);
  const blob = await git(ports, cwd, ['hash-object', '--no-filters', '--', join(folder, keyFile)]);
  const listed = await git(ports, cwd, ['ls-tree', '-r', '-z', '--full-tree', commit]);
  const key = { blob: blob.trim(), ...placeOf(ports, top.trim(), folder) };
  const held = heldIn(committedFiles(listed), key);
  if (held !== undefined && key.folders.includes('')) {
    throw new Error(
      `the set folder is the whole repository, so its commit holds the answer key or can hold it: put the answers into a folder of their own that no commit holds`,
    );
  }
  if (held !== undefined) {
    throw new Error(`the commit ${commit} holds the answer key in ${held}, so the agent could read it`);
  }
}
