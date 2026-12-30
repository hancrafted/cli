import { describe, expect, it } from 'vitest';
import { partVerdict, verdictOf } from './verdict.pure.ts';
import type { FieldEvidence, Verdict } from './verdict.types.ts';

const waiting: FieldEvidence = {
  proposed: ['bug'],
  none: false,
  ours: [],
  gone: [],
  perhapsGone: [],
  present: [],
  left: false,
  typed: false,
};

type Row = readonly [string, Partial<FieldEvidence>, Verdict | undefined];

const NONE = { proposed: [], none: true };

const ROWS: readonly Row[] = [
  ['the Maintainer chose the proposed label', { present: ['bug'] }, 'confirmed'],
  ['the Maintainer chose a different label', { present: ['feature'] }, 'overruled'],
  ['no label yet', {}, 'open'],
  ['left without a label of the field', { left: true }, 'open'],
  ['all of several values, in any order and case', { proposed: ['a', 'b'], present: ['B', 'a'] }, 'confirmed'],
  ['only one of several values', { proposed: ['a', 'b'], present: ['a'] }, 'overruled'],
  ['one value too many', { proposed: ['a'], present: ['a', 'b'] }, 'overruled'],
  ['none: left with a type and no label of the field', { ...NONE, left: true, typed: true }, 'confirmed'],
  ['none: left without a type', { ...NONE, left: true }, 'open'],
  ['none: still waiting', { ...NONE, typed: true }, 'open'],
  ['none: the Maintainer chose a label', { ...NONE, present: ['a'] }, 'overruled'],
  ['none: a label of an earlier run, waiting', { ...NONE, ours: ['a'], present: ['a'] }, 'open'],
  ['none: a label of an earlier run, left', { ...NONE, ours: ['a'], present: ['a'], left: true }, 'overruled'],
  ['nothing applies: no proposal', { proposed: [], left: true, typed: true }, undefined],
  ['nothing applies, but a label of triage is gone', { proposed: [], gone: ['a'] }, 'overruled'],
  ['set by triage and still waiting', { ours: ['bug'], present: ['bug'] }, 'open'],
  ['set by triage and there when it leaves', { ours: ['bug'], present: ['bug'], left: true }, 'confirmed'],
  ['set by triage and gone, at once', { ours: ['bug'], gone: ['bug'] }, 'overruled'],
  ['set by triage and replaced', { ours: ['bug'], gone: ['bug'], present: ['feature'] }, 'overruled'],
  ['a label of triage beside one of the Maintainer', { ours: ['bug'], present: ['bug', 'feature'] }, 'overruled'],
  ['another label of an earlier run, waiting', { ours: ['feature'], present: ['feature'] }, 'open'],
  ['another label of an earlier run, left', { ours: ['feature'], present: ['feature'], left: true }, 'overruled'],
  ['perhaps set and gone', { perhapsGone: ['bug'] }, 'unknown'],
  ['perhaps set and replaced', { perhapsGone: ['bug'], present: ['feature'], left: true }, 'unknown'],
  ['one label surely gone, one perhaps', { gone: ['a'], perhapsGone: ['b'] }, 'overruled'],
];

describe('success cases', () => {
  it.each(ROWS)('gives its verdict when %s', (_name, change, expected) => {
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
    [['confirmed', 'unknown', 'overruled', 'open'], 'overruled'],
    [['confirmed', 'open', 'unknown'], 'unknown'],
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
