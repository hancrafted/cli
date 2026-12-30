import { describe, expect, it } from 'vitest';
import { day, SINCE, verdict } from '../fixtures/ledger-fixtures.pure.ts';
import type { PartVerdict, Verdict } from '../record/verdict.types.ts';
import { confirmedInARow, onePerTicket, overruledOfLast, sinceSwitch } from './counted.pure.ts';
import type { Counted } from './standing.types.ts';

const counted = (position: number, found: Counted['verdict']): Counted => ({
  ticket: String(position),
  position,
  overruledBy: position,
  verdict: found,
  fields: {},
});

const KEEPS = { of: 2, least: 1 };

const actedOn = (ticket: number, found: Verdict, time: string) =>
  verdict(ticket, found, { time: day(1), actedAt: Date.parse(time) });

const rowOf = (verdicts: readonly PartVerdict[]) => confirmedInARow(onePerTicket(verdicts)).map(({ ticket }) => ticket);

describe('success cases', () => {
  it('counts a row by the acts of the Maintainer, newest first, up to the first overruled ticket', () => {
    // ARRANGE
    const verdicts = [
      actedOn(1, 'confirmed', day(2)),
      actedOn(2, 'overruled', day(3)),
      actedOn(3, 'confirmed', day(4)),
      actedOn(4, 'confirmed', day(5)),
    ];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toEqual(['4', '3']);
  });

  it('leaves out open and unknown tickets, and counts four runs on one ticket as one', () => {
    // ARRANGE
    const runs = [2, 3, 4, 5].map((number) => verdict(1, 'confirmed', { time: day(number) }));
    const verdicts = [...runs, verdict(2, 'open'), verdict(3, 'unknown'), verdict(4, 'confirmed')];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toEqual(['4', '1']);
  });
});

describe('failure cases', () => {
  it('ends a row at the newest overruling of a ticket that was overruled twice', () => {
    // ARRANGE
    const verdicts = [
      actedOn(1, 'overruled', day(2)),
      actedOn(1, 'overruled', day(6)),
      actedOn(2, 'confirmed', day(4)),
    ];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('ends a row at an overruling of the same second', () => {
    // ARRANGE
    const verdicts = [actedOn(1, 'confirmed', day(4)), actedOn(2, 'overruled', day(4))];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it.each([
    ['2026-12-04T00:00:01Z', []],
    ['2026-12-04T00:00:02Z', []],
    ['2026-12-04T00:00:03Z', ['1']],
  ])('counts a confirmation of %s after an overruling of 00:00:00 as %o, for GitHub shows acts late', (time, row) => {
    // ARRANGE
    const verdicts = [actedOn(1, 'confirmed', time), actedOn(2, 'overruled', day(4))];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toEqual(row);
  });

  it('counts a ticket as overruled when any of its decisions is', () => {
    // ARRANGE
    const verdicts = [
      verdict(1, 'overruled', { time: day(11), fields: { type: 'overruled' } }),
      verdict(1, 'confirmed', { time: day(12), fields: { type: 'confirmed' } }),
    ];
    // ACT
    const actual = overruledOfLast(onePerTicket(verdicts), KEEPS, 'type');
    // ASSERT
    expect(actual).toEqual({ field: 'type', overruled: 1, of: 1, allowed: 1 });
  });
});

describe('edge cases', () => {
  it('counts only confirmed and overruled tickets among the last ones', () => {
    // ARRANGE
    const tickets = [counted(30, 'open'), counted(20, 'unknown'), counted(10, 'overruled')];
    // ACT
    const actual = overruledOfLast(tickets, KEEPS);
    // ASSERT
    expect(actual).toEqual({ overruled: 1, of: 1, allowed: 1 });
  });

  it('counts only as many of the last tickets as the config says', () => {
    // ARRANGE
    const tickets = [counted(30, 'confirmed'), counted(20, 'confirmed'), counted(10, 'overruled')];
    // ACT
    const actual = overruledOfLast(tickets, KEEPS);
    // ASSERT
    expect(actual).toEqual({ overruled: 0, of: 2, allowed: 1 });
  });

  const again = (setLabels: boolean, overruledOn: string) => [
    verdict(1, 'overruled', { time: overruledOn }),
    verdict(1, 'overruled', { time: day(15), setLabels, fields: { type: 'overruled' } }),
  ];

  it.each([
    ['set no label itself, so the old overruling does not count again', again(false, day(5)), 'open'],
    ['set a label itself, which was removed', again(true, day(5)), 'overruled'],
  ])('judges a ticket that was triaged again after since and %s', (_name, verdicts, found) => {
    // ARRANGE
    const since = SINCE;
    // ACT
    const actual = sinceSwitch(verdicts, since);
    // ASSERT
    expect(actual).toMatchObject([{ verdict: found, fields: { type: found } }]);
  });

  it('takes an overruling after since for no old one', () => {
    // ARRANGE
    const verdicts = again(false, day(12));
    // ACT
    const actual = sinceSwitch(verdicts, SINCE);
    // ASSERT
    expect(actual.map((each) => each.verdict)).toEqual(['overruled', 'overruled']);
  });

  it('counts a decision of the second in which since lies as one after it', () => {
    // ARRANGE
    const verdicts = [verdict(1, 'overruled', { time: '2026-12-10T00:00:00.100Z' })];
    // ACT
    const actual = sinceSwitch(verdicts, '2026-12-10T00:00:00.900Z');
    // ASSERT
    expect(actual).toHaveLength(1);
  });
});
