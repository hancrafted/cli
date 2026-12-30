import type { AbsolutePath } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { FileFormat } from '../ticket/ticket-file.types.ts';
import type { ScoreSet } from './score.types.ts';

export type NeverMiss = Readonly<Record<string, readonly string[]>>;

export interface Answer {
  readonly by: string;
  readonly expected: Readonly<Record<string, string | readonly string[]>>;
}

export interface Answers {
  readonly tickets?: string;
  readonly neverMiss?: NeverMiss;
  readonly bars?: ScoreSet['bars'];
  readonly keywords?: ScoreSet['keywords'];
  readonly answers: Readonly<Record<string, Answer>>;
}

export type ParsedAnswers =
  | { readonly kind: 'parsed'; readonly set: ScoreSet; readonly neverMiss: NeverMiss }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };

export interface AnswersFiles {
  readonly folder: AbsolutePath;
  readonly config: TriageConfig;
  readonly format: FileFormat;
  readonly codeAt: string;
}
