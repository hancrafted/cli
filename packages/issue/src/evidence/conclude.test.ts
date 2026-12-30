import { describe, expect, it } from 'vitest';
import { conclude } from './conclude.pure.ts';
import type { CheckResult, Facts, GoneResult } from './conclude.types.ts';

const CHECKS: readonly CheckResult[] = ['solved', 'not solved', 'unusable', 'none'];

const GONE: readonly GoneResult[] = ['gone', 'still there', 'unusable', 'none'];

const BOTH = [false, true];

const EVERY: readonly Facts[] = CHECKS.flatMap((check) =>
  GONE.flatMap((gone) =>
    BOTH.flatMap((bug) =>
      BOTH.flatMap((wanted) =>
        BOTH.flatMap((contradiction) =>
          BOTH.flatMap((easyToRevert) =>
            BOTH.map((security) => ({ check, gone, bug, wanted, contradiction, easyToRevert, security })),
          ),
        ),
      ),
    ),
  ),
);

const EPIC_TABLE: readonly (readonly [string, (facts: Facts) => boolean])[] = [
  ['solved', (facts) => facts.check === 'solved'],
  ['gone', (facts) => facts.gone === 'gone'],
  [
    'ready',
    (facts) =>
      JSON.stringify([
        facts.check,
        ['none', 'still there'].includes(facts.gone),
        facts.bug,
        facts.wanted,
        facts.contradiction,
        facts.easyToRevert,
        facts.security,
      ]) === JSON.stringify(['not solved', true, true, true, false, true, false]),
  ],
  ['otherwise', () => true],
];

const epicRow = (facts: Facts): string | undefined => EPIC_TABLE.find(([, applies]) => applies(facts))?.[0];

const READY: Facts = {
  check: 'not solved',
  gone: 'still there',
  bug: true,
  wanted: true,
  contradiction: false,
  easyToRevert: true,
  security: false,
};

describe('success cases', () => {
  it('concludes what the first row of the table of the Epic says, for every combination', () => {
    // ARRANGE
    const expected = EVERY.map((facts) => epicRow(facts));
    // ACT
    const actual = EVERY.map((facts) => conclude(facts).conclusion);
    // ASSERT
    expect([EVERY.length, actual]).toEqual([512, expected]);
  });

  it('names no unmet condition for a ready bug', () => {
    // ARRANGE
    const facts = READY;
    // ACT
    const actual = conclude(facts);
    // ASSERT
    expect(actual).toEqual({ conclusion: 'ready', unmet: [] });
  });
});

describe('failure cases', () => {
  it.each([
    [{ check: 'none' }, 'there is no check'],
    [{ check: 'unusable' }, 'the check is not usable'],
    [{ gone: 'unusable' }, 'the script that looks whether the thing is gone is not usable'],
    [{ bug: false }, 'the ticket is not a bug'],
    [{ wanted: false }, 'no document and no line of the ticket says the wanted behaviour'],
    [{ contradiction: true }, 'the wanted behaviour contradicts a decision'],
    [{ easyToRevert: false }, 'the change is not easy to revert'],
    [{ security: true }, 'the ticket or the proposal says security'],
  ] as const)('names the one condition that %j does not meet', (change, unmet) => {
    // ARRANGE
    const facts: Facts = { ...READY, ...change };
    // ACT
    const actual = conclude(facts);
    // ASSERT
    expect(actual).toEqual({ conclusion: 'otherwise', unmet: [unmet] });
  });
});

describe('edge cases', () => {
  it('names each condition that is not met, not only the first', () => {
    // ARRANGE
    const facts: Facts = { ...READY, check: 'none', bug: false, security: true };
    // ACT
    const { unmet } = conclude(facts);
    // ASSERT
    expect(unmet).toHaveLength(3);
  });

  it('names an unmet condition exactly when it concludes otherwise', () => {
    // ARRANGE
    const all = EVERY;
    // ACT
    const actual = all.map(conclude);
    // ASSERT
    expect(actual.filter(({ conclusion, unmet }) => (conclusion === 'otherwise') !== unmet.length > 0)).toEqual([]);
  });
});
