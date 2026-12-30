import { describe, expect, it } from 'vitest';
import type { CheckRun } from '@hancrafted/kernel';
import { reportOf, spoils } from './check-verdict.pure.ts';

const RUN: CheckRun = { exitCode: 10, output: 'fine', milliseconds: 40, timedOut: false, refusals: [] };

const REFUSED: CheckRun = { ...RUN, refusals: ['file-read-data /other (cat)', 'network-bind local:*:0 (node)'] };

const SLOW: CheckRun = { ...RUN, exitCode: null, timedOut: true };

const KILLED: CheckRun = { ...RUN, exitCode: null };

describe('success cases', () => {
  it.each([0, 1, 10, 20, 127])('trusts two clean runs that both end with %i', (exitCode) => {
    // ARRANGE
    const runs = [
      { ...RUN, exitCode },
      { ...RUN, exitCode, output: 'other words', milliseconds: 90 },
    ];
    // ACT
    const actual = reportOf(runs);
    // ASSERT
    expect(actual).toEqual({ verdict: 'trusted', exitCode, runs, reasons: [] });
  });
});

describe('failure cases', () => {
  it.each<[string, readonly CheckRun[], readonly string[]]>([
    ['different codes', [RUN, { ...RUN, exitCode: 20 }], ['the two runs ended with different codes, 10 and 20']],
    [
      'a refusal in the first run',
      [REFUSED],
      ['run 1 tried something forbidden: file-read-data /other (cat); network-bind local:*:0 (node)'],
    ],
    [
      'a refusal in the second run only',
      [RUN, { ...RUN, refusals: ['x (y)'] }],
      ['run 2 tried something forbidden: x (y)'],
    ],
    ['a run without an end', [SLOW], ['run 1 did not end within its time limit']],
    ['a run that a signal ended', [KILLED], ['run 1 was ended by a signal']],
    [
      'two causes in one run',
      [RUN, { ...SLOW, refusals: ['x (y)'] }],
      ['run 2 did not end within its time limit', 'run 2 tried something forbidden: x (y)'],
    ],
  ])('calls %s unusable and says why', (_name, runs, reasons) => {
    // ARRANGE
    const expected = { verdict: 'unusable', runs, reasons };
    // ACT
    const actual = reportOf(runs);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('calls two clean runs unusable when it was told that something was not seen', () => {
    // ARRANGE
    const unseen = 'the log ended';
    // ACT
    const actual = reportOf([RUN, RUN], unseen);
    // ASSERT
    expect(actual).toEqual({ verdict: 'unusable', runs: [RUN, RUN], reasons: [unseen] });
  });
});

describe('edge cases', () => {
  it.each([[[]], [[RUN]], [[RUN, RUN, RUN]]])('trusts nothing but exactly two runs', (runs) => {
    // ARRANGE
    const reasons = ['the script did not run twice'];
    // ACT
    const actual = reportOf(runs);
    // ASSERT
    expect(actual).toEqual({ verdict: 'unusable', runs, reasons });
  });

  it('spoils a check with one run that is slow, refused or killed, and not with an odd code', () => {
    // ARRANGE
    const runs = [RUN, { ...RUN, exitCode: 1 }, REFUSED, SLOW, KILLED];
    // ACT
    const actual = runs.map(spoils);
    // ASSERT
    expect(actual).toEqual([false, false, true, true, true]);
  });
});
