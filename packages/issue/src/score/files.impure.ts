import { dirname, isAbsolute, join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import { answerShapeProblems, parseAnswers } from './answers.pure.ts';
import type { Answers, AnswersFiles } from './answers.types.ts';
import { correctionShapeProblems, parseSet, setProblems } from './set.pure.ts';
import { resultFrom } from './result.pure.ts';
import type { Correction, ParsedSet, ScoreResult } from './score.types.ts';

export const ANSWERS_FILE = 'answers.json';

function textOf(fs: Fs, file: AbsolutePath): string {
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

function correctionsIn(fs: Fs, folder: AbsolutePath): { readonly document: unknown; readonly text: string } {
  const file = join(folder, 'corrections.json') as AbsolutePath;
  if (fs.kindOf(file, true) === undefined) return { document: [], text: '' };
  const text = textOf(fs, file);
  return { document: jsonOf(text, file), text };
}

export function loadAnswers(fs: Fs, { folder, config, codeAt }: AnswersFiles) {
  const file = join(folder, ANSWERS_FILE) as AbsolutePath;
  const text = textOf(fs, file);
  const document = jsonOf(text, file);
  const corrections = correctionsIn(fs, folder);
  const shape = [...answerShapeProblems(document), ...correctionShapeProblems(corrections.document)];
  if (shape.length > 0) throw new Error(shape.join('\n'));
  const answers = document as Answers;
  const named = answers.tickets ?? 'tickets.json';
  const tickets = (isAbsolute(named) ? named : join(folder, named)) as AbsolutePath;
  const entries = fileTicketSource({ fs }, tickets, config.ticketFile).entries();
  const parsed = parseAnswers(answers, { entries, config, codeAt });
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  const { set, neverMiss } = parsed;
  const fixed = corrections.document as readonly Correction[];
  const problems = setProblems(set, config, fixed);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return { set, neverMiss, corrections: fixed, text: `${text}\n${textOf(fs, tickets)}` };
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
