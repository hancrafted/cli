import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const REACH = 300;

interface Wanted {
  readonly values: readonly string[];
  readonly expected: string;
}

const isWanted = (value: unknown): value is Wanted =>
  typeof value === 'object' &&
  value !== null &&
  'expected' in value &&
  'values' in value &&
  Array.isArray(value.values);

const wordsOf = (words: readonly string[]): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${words.join('|')})(?![\\p{L}\\p{N}_-])`, 'giu');

function firstValueOf(output: string, field: string, values: readonly string[]): string | undefined {
  for (const { index } of output.matchAll(wordsOf([field]))) {
    const behind = output.slice(index + field.length, index + field.length + REACH);
    const [found] = behind.match(wordsOf(values)) ?? [];
    if (found !== undefined) return found.toLowerCase();
  }
  return undefined;
}

const grade: Grader = (output, { config }) => {
  const fields = Object.entries(config?.fields ?? {});
  if (fields.length === 0 || !fields.every(([, wanted]) => isWanted(wanted)))
    return verdict(false, 'the assertion needs config.fields, each with values and the expected one');

  const wrong = (fields as [string, Wanted][]).flatMap(([field, { values, expected }]) => {
    const found = firstValueOf(output, field, values);
    return found === expected ? [] : [`${field} is ${found ?? 'not there'} and not ${expected}`];
  });

  return verdict(wrong.length === 0, wrong.length === 0 ? 'each field has the expected value' : wrong.join('; '));
};

export default grade;
