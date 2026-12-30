import type { CheckReport, CheckRun } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { blamesMachine, gradedOf, checkVerdictOf } from './grade.pure.ts';
import type { Graded, Grade, CheckVerdict } from './replay-result.types.ts';

const graded = (result: Grade): Graded =>
  result === 'unusable' || result === 'not graded'
    ? { result, reasons: [], publicReasons: [] }
    : { result, exitCode: result === 'holds' ? 10 : 20, output: '', reasons: [] };

const check = (old: Grade, changed: Grade) => ({ old: graded(old), new: graded(changed) });

const TABLE: readonly (readonly [Grade, Grade, CheckVerdict])[] = [
  ['does not hold', 'holds', 'right'],
  ['does not hold', 'does not hold', 'red after the change'],
  ['does not hold', 'unusable', 'unusable'],
  ['holds', 'holds', 'green before the change'],
  ['holds', 'does not hold', 'green before the change'],
  ['holds', 'unusable', 'green before the change'],
  ['unusable', 'holds', 'unusable'],
  ['unusable', 'does not hold', 'unusable'],
  ['unusable', 'unusable', 'unusable'],
  ['unusable', 'not graded', 'unusable'],
  ['holds', 'not graded', 'green before the change'],
  ['does not hold', 'not graded', 'not graded'],
  ['not graded', 'holds', 'not graded'],
  ['not graded', 'does not hold', 'not graded'],
  ['not graded', 'unusable', 'not graded'],
  ['not graded', 'not graded', 'not graded'],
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

const trusted = (exitCode: number): CheckReport => {
  const each = run({ exitCode, output: 'out' });
  return { verdict: 'trusted', exitCode, runs: [each, each], reasons: [] };
};

describe('success cases', () => {
  it.each(TABLE)('takes a check that is "%s" before and "%s" after as %s', (old, changed, expected) => {
    // ARRANGE
    const offered = check(old, changed);
    // ACT
    const actual = checkVerdictOf(offered);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['no run at all', unusable()],
    ['one clean run', unusable(run())],
    ['two clean runs with one code', unusable(run(), run())],
    ['a refusal that may belong to another program', unusable(run(), run({ refusals: ['?'], isUnclear: true }))],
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
    ['a refused attempt', unusable(run({ refusals: ['network'] })), 'unusable'],
    ['two codes', unusable(run(), run({ exitCode: 10 })), 'unusable'],
    ['a code that is no result', trusted(0), 'unusable'],
    ['a refused attempt that also did not end', unusable(run({ refusals: ['x'], exitCode: null })), 'unusable'],
    ['a blind check runner', unusable(run(), run()), 'not graded'],
    ['a refusal of nobody knows whom', unusable(run({ refusals: ['?'], isUnclear: true })), 'not graded'],
    [
      'such a refusal beside one of its own',
      unusable(run({ refusals: ['?'], isUnclear: true }), run({ refusals: ['x'] })),
      'unusable',
    ],
    ['no run at all', unusable(), 'not graded'],
    ['a run that a signal ended', unusable(run({ exitCode: null })), 'not graded'],
    ['a run that ended with a code after its time', unusable(run({ timedOut: true })), 'not graded'],
  ])('takes %s for the fault of the script or of the machine', (_what, report, expected) => {
    // ARRANGE
    const fresh = undefined;
    // ACT
    const actual = gradedOf(report, fresh);
    // ASSERT
    expect(actual.result).toBe(expected);
  });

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
    const actual = checkVerdictOf(offered);
    // ASSERT
    expect(actual).toBe('none');
  });

  it('keeps the code, the output and the reasons of a result', () => {
    // ARRANGE
    const report = trusted(10);
    // ACT
    const actual = gradedOf(report);
    // ASSERT
    expect(actual).toEqual({ result: 'holds', exitCode: 10, output: 'out', reasons: [] });
  });

  it.each([
    ['never ended before', undefined, 'not graded'],
    ['did not end in an earlier grading either', { ...graded('not graded'), unended: true }, 'unusable'],
    ['was not graded for another reason', graded('not graded'), 'not graded'],
  ] as const)('grades a script that does not end, and that %s', (_what, before, expected) => {
    // ARRANGE
    const report = unusable(run({ timedOut: true }));
    // ACT
    const actual = gradedOf(report, before);
    // ASSERT
    expect(actual).toEqual({
      result: expected,
      reasons: ['why'],
      publicReasons: ['why'],
      ...(expected === 'not graded' ? { unended: true } : {}),
    });
  });
});
