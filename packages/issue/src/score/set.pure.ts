import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import { anyText, filledText, listOf, mapOf, objectOf, textMatching, trueOrFalse } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { Correction, Expectation, ParsedSet, ScoreSet } from './score.types.ts';

const COMMIT = /^[0-9a-f]{7,64}$/;

export const positive: ShapeCheck = (value, path) =>
  Number.isSafeInteger(value) && (value as number) > 0 ? [] : [`${path}: must be a whole number above 0`];

const words = listOf(filledText);

const expectation = objectOf({ required: { must: words, may: words } });

const ticket = objectOf({
  required: {
    id: filledText,
    title: filledText,
    body: anyText,
    labels: words,
    open: trueOrFalse,
    author: anyText,
    updatedAt: anyText,
    comments: listOf(objectOf({ required: { author: anyText, writtenAt: anyText, text: anyText } })),
  },
});

const scoreCase = objectOf({
  required: {
    id: filledText,
    ticket,
    expected: mapOf(expectation, { filled: true }),
    source: objectOf({
      required: { url: textMatching(/^https:\/\/[^\s()]+$/, 'must be a web address'), commits: words },
    }),
  },
});

const setShape = objectOf({
  required: {
    codeAt: textMatching(COMMIT, 'must be the hash of a commit'),
    bars: mapOf(positive, { filled: true }),
    keywords: mapOf(mapOf(words)),
    cases: listOf(scoreCase),
  },
});

const correctionsShape = listOf(
  objectOf({
    required: { case: filledText, field: filledText, expected: expectation, reason: filledText, by: filledText },
  }),
);

const isValue = (field: FieldConfig, value: string): boolean =>
  Object.hasOwn(field.values, value) || (value === 'none' && field.choose === 'some-or-none');

const TAKES: Readonly<Record<FieldConfig['choose'], string>> = {
  one: 'exactly one value',
  'some-or-none': 'at least one value, or "none" alone',
  'where-it-applies': 'any number of values',
};

function canBeMet({ choose }: FieldConfig, { must, may }: Expectation): boolean {
  if (choose === 'where-it-applies') return true;
  const needed = new Set(must).size;
  return may.length > 0 && (needed <= 1 || (choose === 'some-or-none' && !must.includes('none')));
}

export function expectationProblems(field: FieldConfig, { must, may }: Expectation, path: string): readonly string[] {
  const unknown = [...new Set([...must, ...may])].filter((value) => !isValue(field, value));
  if (unknown.length > 0) return unknown.map((value) => `${path}: the field has no value ${JSON.stringify(value)}`);
  if (!must.every((value) => may.includes(value))) return [`${path}: "may" must hold each value of "must"`];
  return canBeMet(field, { must, may })
    ? []
    : [`${path}: no proposal can meet it, because the field takes ${TAKES[field.choose]}`];
}

const repeated = (values: readonly string[]): readonly string[] =>
  values.filter((value, index) => values.indexOf(value) !== index);

function caseProblems({ bars, cases }: ScoreSet, config: TriageConfig): readonly string[] {
  const twice = repeated(cases.map((each) => each.id)).map((id) => `set.cases: ${JSON.stringify(id)} comes twice`);
  const each = cases.flatMap(({ id, expected }) =>
    Object.keys(bars).flatMap((name) => {
      const field = config.fields[name];
      const wanted = expected[name];
      if (field === undefined) return [];
      if (wanted === undefined) return [`set.cases: ${id} expects nothing for the field ${JSON.stringify(name)}`];
      return expectationProblems(field, wanted, `set.cases: ${id}.${name}`);
    }),
  );
  return [...twice, ...each];
}

function fieldProblems({ bars, cases }: ScoreSet, { fields }: TriageConfig): readonly string[] {
  const unknown = Object.keys(bars)
    .filter((name) => !Object.hasOwn(fields, name))
    .map((name) => `set.bars.${name}: the config has no field ${JSON.stringify(name)}`);
  const expected = new Set(cases.flatMap((each) => Object.keys(each.expected)));
  const barless = [...expected]
    .filter((name) => !Object.hasOwn(bars, name))
    .map((name) => `set.bars: has no bar for the field ${JSON.stringify(name)} that a case expects`);
  return [...unknown, ...barless];
}

function correctionProblems(correction: Correction, path: string, known: Known): readonly string[] {
  const { set, config } = known;
  if (!set.cases.some((each) => each.id === correction.case)) {
    return [`${path}.case: the set has no case ${JSON.stringify(correction.case)}`];
  }
  const field = config.fields[correction.field];
  if (!Object.hasOwn(set.bars, correction.field) || field === undefined) {
    return [`${path}.field: the set scores no field ${JSON.stringify(correction.field)}`];
  }
  return expectationProblems(field, correction.expected, `${path}.expected`);
}

interface Known {
  readonly set: ScoreSet;
  readonly config: TriageConfig;
}

export function allCorrectionProblems(corrections: readonly Correction[], known: Known): readonly string[] {
  const targets = corrections.map((each) => `${each.case} ${each.field}`);
  const twice = repeated(targets).map((target) => `corrections: ${target} is corrected twice`);
  const each = corrections.flatMap((correction, index) =>
    correctionProblems(correction, `corrections[${index}]`, known),
  );
  return [...twice, ...each];
}

function setProblems(set: ScoreSet, config: TriageConfig, corrections: readonly Correction[]): readonly string[] {
  const wrongFields = fieldProblems(set, config);
  if (wrongFields.length > 0) return wrongFields;
  return [...caseProblems(set, config), ...allCorrectionProblems(corrections, { set, config })];
}

export const correctionShapeProblems = (document: unknown): readonly string[] =>
  correctionsShape(document, 'corrections');

const refused = (problems: readonly string[]): ParsedSet => ({ kind: 'refused', problems });

export function parseSet(documents: { set: unknown; corrections: unknown }, config: TriageConfig): ParsedSet {
  const shape = [...setShape(documents.set, 'set'), ...correctionShapeProblems(documents.corrections)];
  if (shape.length > 0) return refused(shape);
  const set = documents.set as ScoreSet;
  const corrections = documents.corrections as readonly Correction[];
  const problems = setProblems(set, config, corrections);
  return problems.length === 0 ? { kind: 'parsed', set, corrections } : refused(problems);
}
