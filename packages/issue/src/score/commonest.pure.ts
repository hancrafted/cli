import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import { isRight } from './expected.pure.ts';
import type { Labels, ScoreSet } from './score.types.ts';

function candidatesOf({ choose, values }: FieldConfig): readonly Labels[string][] {
  const single = Object.keys(values).map((value) => [value]);
  if (choose === 'one') return single;
  return [...single, choose === 'some-or-none' ? ['none'] : []];
}

function commonestOf(field: string, config: FieldConfig, { cases }: ScoreSet): Labels[string] {
  const counted = candidatesOf(config).map((named) => ({
    named,
    right: cases.filter(({ expected }) => expected[field] !== undefined && isRight(named, expected[field])).length,
  }));
  return counted.toSorted((a, b) => b.right - a.right)[0]?.named ?? [];
}

export const commonestLabels = (set: ScoreSet, { fields }: TriageConfig): Labels =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([name]) => Object.hasOwn(set.bars, name))
      .map(([name, field]) => [name, commonestOf(name, field, set)]),
  );
