import type { TriageConfig } from '../config/config.types.ts';
import { anyText, filledText, listOf, mapOf, objectOf } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { FileEntry } from '../ticket/ticket-file.types.ts';
import type { Answer, Answers, ParsedAnswers } from './answers.types.ts';
import type { Expectation, ScoreCase, ScoreSet } from './score.types.ts';
import { expectationProblems, positive } from './set.pure.ts';

export const ANSWERS_FILE = 'answers.json';

const words = listOf(filledText);

const expected: ShapeCheck = (value, path) =>
  typeof value === 'string' ? filledText(value, path) : words(value, path);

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

export const answerShapeProblems = (document: unknown): readonly string[] => shape(document, ANSWERS_FILE);

const noField = (path: string, name: string): string =>
  `${path}.${name}: the config has no field ${JSON.stringify(name)}`;

function valueProblems(
  named: Readonly<Record<string, readonly string[]>>,
  path: string,
  { fields }: TriageConfig,
): readonly string[] {
  return Object.entries(named).flatMap(([name, values]) => {
    const field = Object.hasOwn(fields, name) ? fields[name] : undefined;
    if (field === undefined) return [noField(path, name)];
    return values
      .filter((value) => !Object.hasOwn(field.values, value))
      .map((value) => `${path}.${name}: the field has no value ${JSON.stringify(value)}`);
  });
}

function expectationOf(value: string | readonly string[]): Expectation {
  const values = typeof value === 'string' ? [value] : value;
  return { must: values, may: values };
}

function scoredFields({ bars = {}, neverMiss = {}, answers }: Answers): readonly string[] {
  const expectedFields = Object.values(answers).flatMap((each) => Object.keys(each.expected));
  return [...new Set([...Object.keys(neverMiss), ...expectedFields, ...Object.keys(bars)])];
}

function answerProblems([id, { expected: values }]: readonly [string, Answer], known: Known): readonly string[] {
  const path = `${ANSWERS_FILE}.answers.${id}.expected`;
  const { fields } = known.config;
  const missing = known.scored
    .filter((name) => !Object.hasOwn(values, name))
    .map((name) => `${path}: has no value for the field ${JSON.stringify(name)}`);
  const wrong = Object.entries(values).flatMap(([name, value]) => {
    const field = Object.hasOwn(fields, name) ? fields[name] : undefined;
    if (field === undefined) return [noField(path, name)];
    return expectationProblems(field, expectationOf(value), `${path}.${name}`);
  });
  return [...missing, ...wrong];
}

function declaredProblems({ neverMiss = {}, bars = {}, keywords = {} }: Answers, config: TriageConfig) {
  if (Object.keys({ ...neverMiss, ...bars }).length === 0) {
    return [`${ANSWERS_FILE}: names no bar: add "neverMiss" or "bars"`];
  }
  const wordsFor = Object.fromEntries(Object.entries(keywords).map(([name, values]) => [name, Object.keys(values)]));
  return [
    ...Object.entries(neverMiss)
      .filter(([, values]) => values.length === 0)
      .map(([name]) => `${ANSWERS_FILE}.neverMiss.${name}: must not be empty`),
    ...valueProblems(neverMiss, `${ANSWERS_FILE}.neverMiss`, config),
    ...valueProblems(wordsFor, `${ANSWERS_FILE}.keywords`, config),
    ...Object.keys(bars)
      .filter((name) => !Object.hasOwn(config.fields, name))
      .map((name) => noField(`${ANSWERS_FILE}.bars`, name)),
  ];
}

function caseOf(id: string, { expected: values }: Answer, entry: FileEntry | undefined): ScoreCase | string {
  const path = `${ANSWERS_FILE}.answers.${id}`;
  if (entry === undefined) return `${path}: the file holds no ticket ${JSON.stringify(id)}`;
  if ('problem' in entry) return `${path}: ${entry.problem}`;
  const pairs = Object.entries(values).map(([name, value]) => [name, expectationOf(value)] as const);
  return { id, ticket: entry.ticket, expected: Object.fromEntries(pairs) };
}

interface Known {
  readonly scored: readonly string[];
  readonly config: TriageConfig;
}

interface Given {
  readonly entries: readonly FileEntry[];
  readonly config: TriageConfig;
  readonly codeAt: string;
}

const refused = (problems: readonly string[]): ParsedAnswers => ({ kind: 'refused', problems });

export function parseAnswers(answers: Answers, { entries, config, codeAt }: Given): ParsedAnswers {
  const declared = declaredProblems(answers, config);
  if (declared.length > 0) return refused(declared);
  const scored = scoredFields(answers);
  const answered = Object.entries(answers.answers);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const made = answered.map(([id, each]) => caseOf(id, each, byId.get(id)));
  const problems = [
    ...made.filter((each) => typeof each === 'string'),
    ...answered.flatMap((each) => answerProblems(each, { scored, config })),
  ];
  if (problems.length > 0) return refused(problems);
  const { neverMiss = {}, keywords = {}, bars = {} } = answers;
  const noBars = Object.fromEntries(scored.map((name) => [name, 0]));
  const set: ScoreSet = { codeAt, bars: { ...noBars, ...bars }, keywords, cases: made as readonly ScoreCase[] };
  const notScored = entries.map(({ id }) => id).filter((id) => !Object.hasOwn(answers.answers, id));
  return { kind: 'parsed', set, neverMiss, notScored };
}
