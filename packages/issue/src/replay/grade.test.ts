import type { CheckReport, CheckRun } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { blamesMachine, gradedOf, verdictOf } from './grade.pure.ts';
import type { Outcome, Verdict } from './replay-result.types.ts';

const graded = (result: Outcome) => ({ result, reasons: [] });

const check = (old: Outcome, changed: Outcome) => ({ old: graded(old), new: graded(changed) });

const TABLE: readonly (readonly [Outcome, Outcome, Verdict])[] = [
  ['does not hold', 'holds', 'right'],
  ['does not hold', 'does not hold', 'red after the change'],
  ['does not hold', 'unusable', 'unusable'],
  ['holds', 'holds', 'green before the change'],
  ['holds', 'does not hold', 'green before the change'],
  ['holds', 'unusable', 'green before the change'],
  ['unusable', 'holds', 'unusable'],
  ['unusable', 'does not hold', 'unusable'],
  ['unusable', 'unusable', 'unusable'],
];

const run = (changes: Partial<CheckRun> = {}): CheckRun => ({
  exitCode: 20,
  output: '',
  milliseconds: 1,
  timedOut: false,
  refusals: [],
  ...changes,
});

const unusable = (...runs: readonly CheckRun[]): CheckReport => ({ verdict: 'unusable', runs, reasons: ['why'] });

describe('success cases', () => {
  it.each(TABLE)('takes a check that is "%s" before and "%s" after as %s', (old, changed, expected) => {
    // ARRANGE
    const offered = check(old, changed);
    // ACT
    const actual = verdictOf(offered);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['no run at all', unusable()],
    ['one clean run', unusable(run())],
    ['two clean runs with one code', unusable(run(), run())],
  ])('blames the machine for %s', (_what, report) => {
    // ARRANGE
    const expected = true;
    // ACT
    const actual = blamesMachine(report);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['a run that did not end', unusable(run({ timedOut: true, exitCode: null }))],
    ['a run that a signal ended', unusable(run({ exitCode: null }))],
    ['a refused attempt', unusable(run({ refusals: ['network'] }))],
    ['two codes', unusable(run(), run({ exitCode: 10 }))],
    ['a trusted report', { verdict: 'trusted', exitCode: 20, runs: [run(), run()], reasons: [] } as const],
  ])('does not blame the machine for %s', (_what, report) => {
    // ARRANGE
    const expected = false;
    // ACT
    const actual = blamesMachine(report);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('names a check "none" when the agent offered none', () => {
    // ARRANGE
    const offered = undefined;
    // ACT
    const actual = verdictOf(offered);
    // ASSERT
    expect(actual).toBe('none');
  });

  it('keeps the code, the output and the reasons of a result under one word for both kinds', () => {
    // ARRANGE
    const result = { result: 'gone' as const, exitCode: 10, output: 'out', reasons: [] };
    // ACT
    const actual = gradedOf(result);
    // ASSERT
    expect(actual).toEqual({ ...result, result: 'holds' });
  });
});
