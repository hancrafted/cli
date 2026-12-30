import { describe, expect, it } from 'vitest';
import { day, verdict } from '../fixtures/ledger-fixtures.pure.ts';
import { isRowDecided, rowOf } from './row.pure.ts';

const NEVER = Number.NEGATIVE_INFINITY;

const at = (number: number): number => Date.parse(day(number));

const confirmed = (...days: readonly number[]) =>
  days.map((number) => verdict(number, 'confirmed', { time: day(1), actedAt: at(number) }));

describe('success cases', () => {
  it('gives the tickets of the row and the oldest act that the bar needs', () => {
    // ARRANGE
    const verdicts = confirmed(2, 3, 4);
    // ACT
    const actual = rowOf(verdicts, { needed: 2, fell: NEVER });
    // ASSERT
    expect(actual).toEqual({ tickets: ['4', '3', '2'], from: at(3) });
  });

  it('has decided a row once enough tickets after the horizon are confirmed', () => {
    // ARRANGE
    const verdicts = confirmed(3, 4);
    // ACT
    const actual = isRowDecided(verdicts, 2, at(2));
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it('counts no ticket whose act came before the last fall', () => {
    // ARRANGE
    const verdicts = confirmed(2, 5, 6);
    // ACT
    const actual = rowOf(verdicts, { needed: 3, fell: at(5) });
    // ASSERT
    expect(actual.tickets).toEqual(['6']);
  });

  it('has not decided a row while an older ticket may still hold a newer act', () => {
    // ARRANGE
    const verdicts = confirmed(2, 4);
    // ACT
    const actual = isRowDecided(verdicts, 2, at(3));
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('has not decided a row by an overruling of before the horizon', () => {
    // ARRANGE
    const verdicts = [verdict(9, 'overruled', { actedAt: at(2) })];
    // ACT
    const actual = isRowDecided(verdicts, 1, at(3));
    // ASSERT
    expect(actual).toBe(false);
  });

  it.each([
    [2000, false, []],
    [3000, true, ['1']],
  ])('knows a confirmation %d ms after the horizon: %s', (after, isDecided, tickets) => {
    // ARRANGE
    const verdicts = [verdict(1, 'confirmed', { time: day(1), actedAt: at(3) + after })];
    // ACT
    const actual = [isRowDecided(verdicts, 1, at(3)), rowOf(verdicts, { needed: 1, fell: NEVER }, at(3)).tickets];
    // ASSERT
    expect(actual).toEqual([isDecided, tickets]);
  });

  it('has decided a row that an overruling after the horizon ends', () => {
    // ARRANGE
    const verdicts = [...confirmed(5), verdict(9, 'overruled', { actedAt: at(4) })];
    // ACT
    const actual = isRowDecided(verdicts, 2, at(3));
    // ASSERT
    expect(actual).toBe(true);
  });

  it('leaves out acts of before the horizon, because a ticket that was not read may lie between', () => {
    // ARRANGE
    const verdicts = confirmed(2, 5, 6);
    // ACT
    const actual = rowOf(verdicts, { needed: 3, fell: NEVER }, at(4));
    // ASSERT
    expect(actual.tickets).toEqual(['6', '5']);
  });
});
