import { dirname, isAbsolute, join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import { ANSWERS_FILE, answerShapeProblems, parseAnswers } from './answers.pure.ts';
import type { Answers, AnswersFiles } from './answers.types.ts';
import { allCorrectionProblems, correctionShapeProblems, parseSet } from './set.pure.ts';
import { repeatedKeyProblems } from '../text/repeated-keys.pure.ts';
import { resultFrom } from './result.pure.ts';
import type { Correction, ParsedSet, ScoreResult } from './score.types.ts';

const CORRECTIONS_FILE = 'corrections.json';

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

function handWrittenOf(text: string, file: string, name: string): unknown {
  const document = jsonOf(text, file);
  const problems = repeatedKeyProblems(text, name);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return document;
}

export function loadSet(
  fs: Fs,
  folder: AbsolutePath,
  config: TriageConfig,
): { readonly parsed: ParsedSet; readonly text: string } {
  const set = join(folder, 'set.json') as AbsolutePath;
  const corrections = join(folder, CORRECTIONS_FILE) as AbsolutePath;
  const text = textOf(fs, set);
  const documents = {
    set: jsonOf(text, set),
    corrections: handWrittenOf(textOf(fs, corrections), corrections, CORRECTIONS_FILE),
  };
  return { parsed: parseSet(documents, config), text };
}

function correctionsIn(fs: Fs, folder: AbsolutePath): unknown {
  const file = join(folder, CORRECTIONS_FILE) as AbsolutePath;
  return fs.kindOf(file, true) === undefined ? [] : handWrittenOf(textOf(fs, file), file, CORRECTIONS_FILE);
}

export function loadAnswers(fs: Fs, { folder, config, codeAt }: AnswersFiles) {
  const file = join(folder, ANSWERS_FILE) as AbsolutePath;
  const text = textOf(fs, file);
  const document = handWrittenOf(text, file, ANSWERS_FILE);
  const corrections = correctionsIn(fs, folder);
  const shape = [...answerShapeProblems(document), ...correctionShapeProblems(corrections)];
  if (shape.length > 0) throw new Error(shape.join('\n'));
  const answers = document as Answers;
  const named = answers.tickets ?? 'tickets.json';
  const tickets = (isAbsolute(named) ? named : join(folder, named)) as AbsolutePath;
  const entries = fileTicketSource({ fs }, tickets, config.ticketFile).entries();
  const parsed = parseAnswers(answers, { entries, config, codeAt });
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  const { set, neverMiss, notScored } = parsed;
  const fixed = corrections as readonly Correction[];
  const problems = allCorrectionProblems(fixed, { set, config });
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return { set, neverMiss, notScored, corrections: fixed, text: `${text}\n${textOf(fs, tickets)}` };
}

export const loadJson = (fs: Fs, file: AbsolutePath): unknown => jsonOf(textOf(fs, file), file);

export function loadHandWritten(fs: Fs, file: AbsolutePath, name: string): { document: unknown; text: string } {
  const text = textOf(fs, file);
  return { document: handWrittenOf(text, file, name), text };
}

export function loadResult(fs: Fs, file: AbsolutePath): ScoreResult {
  return resultFrom(loadJson(fs, file));
}

export function writeResult(fs: Fs, file: AbsolutePath, result: object): void {
  try {
    fs.makeDirectory(dirname(file) as AbsolutePath, false);
    fs.write(file, `${JSON.stringify(result, undefined, 2)}\n`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`cannot write the result ${file}: ${reason}`, { cause: error });
  }
}
