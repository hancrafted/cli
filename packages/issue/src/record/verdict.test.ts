import { describe, expect, it } from 'vitest';
import { partVerdict, verdictOf } from './verdict.pure.ts';
import type { FieldEvidence, Verdict } from './verdict.types.ts';

const waiting: FieldEvidence = { proposed: ['bug'], none: false, set: [], present: [], left: false, typed: false };

type Row = readonly [string, Partial<FieldEvidence>, Verdict | undefined];

const ROWS: readonly Row[] = [
  ['step 1: the proposed label is there', { present: ['bug'] }, 'confirmed'],
  ['step 1: a different label', { present: ['feature'], left: true }, 'overruled'],
  ['step 1: no label yet', {}, 'open'],
  ['step 1: left without a label of the field', { left: true }, 'open'],
  ['step 1: all of several values', { proposed: ['a', 'b'], present: ['B', 'a'] }, 'confirmed'],
  ['step 1: only one of several values', { proposed: ['a', 'b'], present: ['a'], left: true }, 'overruled'],
  ['step 1: one value too many', { proposed: ['a'], present: ['a', 'b'] }, 'overruled'],
  [
    'none: left with a type and no label of the field',
    { proposed: [], none: true, left: true, typed: true },
    'confirmed',
  ],
  ['none: left without a type', { proposed: [], none: true, left: true }, 'open'],
  ['none: still waiting', { proposed: [], none: true, typed: true }, 'open'],
  ['none: a label of the field is there', { proposed: [], none: true, present: ['a'] }, 'overruled'],
  ['nothing applies: no proposal', { proposed: [], left: true, typed: true }, undefined],
  ['step 2: set and still waiting', { set: ['bug'], present: ['bug'] }, 'open'],
  ['step 2: set and there when it leaves', { set: ['bug'], present: ['bug'], left: true }, 'confirmed'],
  ['step 2: removed, at once', { set: ['bug'] }, 'overruled'],
  ['step 2: replaced, at once', { set: ['bug'], present: ['feature'] }, 'overruled'],
  [
    'step 2: a later proposal differs from the set label',
    { proposed: ['feature'], set: ['bug'], present: ['bug'], left: true },
    'overruled',
  ],
];

describe('success cases', () => {
  it.each(ROWS)('gives %s its verdict', (_name, change, expected) => {
    // ARRANGE
    const evidence = { ...waiting, ...change };
    // ACT
    const actual = verdictOf(evidence);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each<readonly [readonly (Verdict | undefined)[], Verdict | undefined]>([
    [['confirmed', 'overruled', 'open'], 'overruled'],
    [['confirmed', 'open'], 'open'],
    [['confirmed', undefined], 'confirmed'],
  ])('gives a part with fields %j the weakest verdict', (verdicts, expected) => {
    // ARRANGE
    const fields = verdicts;
    // ACT
    const actual = partVerdict(fields);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('gives a part without any verdict none', () => {
    // ARRANGE
    const fields = [undefined];
    // ACT
    const actual = partVerdict(fields);
    // ASSERT
    expect(actual).toBeUndefined();
  });
});
