import { dirname, join } from 'node:path';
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

export function writeResult(fs: Fs, file: AbsolutePath, result: ScoreResult): void {
  try {
    fs.makeDirectory(dirname(file) as AbsolutePath, false);
    fs.write(file, `${JSON.stringify(result, undefined, 2)}\n`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`cannot write the result ${file}: ${reason}`, { cause: error });
  }
}

export function resultFolder(ports: Pick<Ports, 'machine'>, repository: string): AbsolutePath {
  return join(ports.machine.stateDirectory, 'issue', ...repository.split('/'), 'scores') as AbsolutePath;
}
