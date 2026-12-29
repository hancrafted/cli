import { isAbsolute, join, relative } from 'node:path';
import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { parseSet } from './set.pure.ts';
import { resultFrom } from './result.pure.ts';
import type { ParsedSet, ScoreResult } from './score.types.ts';

export function textOf(fs: Fs, file: AbsolutePath): string {
  const read = fs.read(file);
  if (read.kind === 'text') return read.text;
  throw new Error(read.kind === 'missing' ? `there is no file ${file}` : `cannot read ${file}: ${read.code}`);
}

function jsonOf(text: string, file: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`${file} is not valid JSON`, { cause: error });
  }
}

export function loadSet(
  fs: Fs,
  folder: AbsolutePath,
  config: TriageConfig,
): { readonly parsed: ParsedSet; readonly text: string } {
  const set = join(folder, 'set.json') as AbsolutePath;
  const corrections = join(folder, 'corrections.json') as AbsolutePath;
  const text = textOf(fs, set);
  const documents = { set: jsonOf(text, set), corrections: jsonOf(textOf(fs, corrections), corrections) };
  return { parsed: parseSet(documents, config), text };
}

export function loadResult(fs: Fs, file: AbsolutePath): ScoreResult {
  return resultFrom(jsonOf(textOf(fs, file), file));
}

interface Copied {
  readonly cwd: AbsolutePath;
  readonly folder: AbsolutePath;
  readonly commit: string;
}

function insideOf(cwd: AbsolutePath, folder: AbsolutePath): string | undefined {
  const inside = relative(cwd, folder);
  if (inside.startsWith('..') || isAbsolute(inside)) return undefined;
  return inside || '.';
}

export async function refuseAnswerKey(ports: Pick<Ports, 'proc' | 'machine'>, { cwd, folder, commit }: Copied) {
  const path = insideOf(cwd, folder);
  const environment = ports.machine.baseEnvironment({}, (name) => name.startsWith('GIT_'));
  const args = ['ls-tree', '-r', '--name-only', commit, '--', path ?? '.'];
  const listed = await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  if (listed.code !== 0) throw new Error(`cannot read the commit ${commit} of the set: ${listed.stderr.trim()}`);
  if (path !== undefined && listed.stdout.trim() !== '') {
    throw new Error(`the commit ${commit} holds the answer key in ${path}, so the agent could read it`);
  }
}

export function resultFolder(ports: Pick<Ports, 'machine'>, repository: string): AbsolutePath {
  return join(ports.machine.stateDirectory, 'issue', ...repository.split('/'), 'scores') as AbsolutePath;
}
