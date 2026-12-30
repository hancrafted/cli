import type { TriageConfig } from '../config/config.types.ts';
import { anyText, filledText, listOf, mapOf, objectOf } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import type { FileEntry } from '../ticket/ticket-file.types.ts';
import type { Answer, Answers, NeverMiss, ParsedAnswers } from './answers.types.ts';
import type { ScoreCase, ScoreSet } from './score.types.ts';
import { positive, setProblems } from './set.pure.ts';

const words = listOf(filledText);

const expected: Check = (value, path) => (typeof value === 'string' ? filledText(value, path) : words(value, path));

const answer = objectOf({ required: { by: filledText, expected: mapOf(expected, { filled: true }) } });

const shape = objectOf({
  required: { answers: mapOf(answer, { filled: true }) },
  optional: {
    tickets: anyText,
    neverMiss: mapOf(listOf(filledText)),
    bars: mapOf(positive),
    keywords: mapOf(mapOf(words)),
  },
});

export const answerShapeProblems = (document: unknown): readonly string[] => shape(document, 'answers');

const isValueOf = ({ fields }: TriageConfig, name: string, value: string): boolean =>
  Object.hasOwn(fields[name]?.values ?? {}, value);

function neverMissProblems(neverMiss: NeverMiss, config: TriageConfig): readonly string[] {
  return Object.entries(neverMiss).flatMap(([name, values]) => {
    const path = `answers.neverMiss.${name}`;
    if (!Object.hasOwn(config.fields, name)) return [`${path}: the config has no field ${JSON.stringify(name)}`];
    return values
      .filter((value) => !isValueOf(config, name, value))
      .map((value) => `${path}: the field has no value ${JSON.stringify(value)}`);
  });
}

const listed = (value: string | readonly string[]): readonly string[] => (typeof value === 'string' ? [value] : value);

function caseOf(id: string, { expected: values }: Answer, entry: FileEntry | undefined): ScoreCase | string {
  if (entry === undefined) return `answers.${id}: the file holds no ticket ${JSON.stringify(id)}`;
  if ('problem' in entry) return `answers.${id}: ${entry.problem}`;
  const pairs = Object.entries(values).map(
    ([name, value]) => [name, { must: listed(value), may: listed(value) }] as const,
  );
  return { id, ticket: entry.ticket, expected: Object.fromEntries(pairs) };
}

function barsOf({ bars = {}, neverMiss = {}, answers }: Answers): ScoreSet['bars'] {
  const expectedFields = Object.values(answers).flatMap((each) => Object.keys(each.expected));
  const scored = [...Object.keys(neverMiss), ...expectedFields];
  return { ...Object.fromEntries(scored.map((name) => [name, 0])), ...bars };
}

interface Known {
  readonly entries: readonly FileEntry[];
  readonly config: TriageConfig;
  readonly codeAt: string;
}

const refused = (problems: readonly string[]): ParsedAnswers => ({ kind: 'refused', problems });

function declaredProblems({ neverMiss = {}, bars = {} }: Answers, config: TriageConfig): readonly string[] {
  if (Object.keys({ ...neverMiss, ...bars }).length === 0) return ['answers: names no bar: add "neverMiss" or "bars"'];
  return neverMissProblems(neverMiss, config);
}

export function parseAnswers(answers: Answers, { entries, config, codeAt }: Known): ParsedAnswers {
  const declared = declaredProblems(answers, config);
  if (declared.length > 0) return refused(declared);
  const made = Object.entries(answers.answers).map(([id, each]) =>
    caseOf(
      id,
      each,
      entries.find((entry) => entry.id === id),
    ),
  );
  const missing = made.filter((each) => typeof each === 'string');
  if (missing.length > 0) return refused(missing);
  const { neverMiss = {}, keywords = {} } = answers;
  const set = { codeAt, bars: barsOf(answers), keywords, cases: made as readonly ScoreCase[] };
  const problems = setProblems(set, config, []);
  return problems.length === 0 ? { kind: 'parsed', set, neverMiss } : refused(problems);
}
