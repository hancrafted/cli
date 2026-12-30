import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { proposedValues } from '../../lib/proposed-values.pure.ts';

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

const grade: Grader = (output, { config }) => {
  const fields = Object.entries(config?.fields ?? {});
  if (fields.length === 0 || !fields.every((entry): entry is [string, Wanted] => isWanted(entry[1])))
    return verdict(false, 'the assertion needs config.fields, each with values and the expected one');

  const proposed = proposedValues(output, Object.fromEntries(fields.map(([field, { values }]) => [field, values])));
  const wrong = fields.flatMap(([field, { expected }]) => {
    const found = proposed[field] ?? [];
    return found.join() === expected ? [] : [`${field} is ${found.join(' and ') || 'not there'} and not ${expected}`];
  });

  return verdict(wrong.length === 0, wrong.length === 0 ? 'each field has the expected value' : wrong.join('; '));
};

export default grade;
