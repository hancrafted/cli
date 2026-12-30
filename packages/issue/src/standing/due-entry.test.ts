import { describe, expect, it } from 'vitest';
import type { BarConfig, TriageConfig } from '../config/config.types.ts';
import { day, earnedAt, factsOf, fallenAt, NOW, scoreAt, verdict } from '../fixtures/ledger-fixtures.pure.ts';
import type { PartVerdict, Verdict } from '../record/verdict.types.ts';
import { dueEntry } from './due-entry.pure.ts';
import type { Facts } from './standing.types.ts';

const SCORE: BarConfig = { score: 'labels' };

const ROW: BarConfig = { confirmed: 2 };

const BOTH: BarConfig = { score: 'labels', confirmed: 2 };

const KEPT: BarConfig = { score: 'labels', keeps: { of: 3, least: 2 } };

const FULL = { tickets: ['3', '2', '1'], from: day(4) };

const due = (facts: Facts) => dueEntry(facts, 'closing', NOW);

const measured = (...scores: Facts['measured'][number][]) => ({ measured: scores });

describe('success cases', () => {
  it('earns by a score that meets its bar', () => {
    // ARRANGE
    const facts = factsOf({ bar: SCORE, facts: measured(scoreAt(day(4))) });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toEqual(earnedAt(NOW, SCORE, { proof: { from: day(4), score: { at: day(4), progress: 'all' } } }));
  });

  it('earns by a full row, and names the tickets that the bar needed', () => {
    // ARRANGE
    const facts = factsOf({ bar: ROW, seen: { row: FULL } });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toEqual(earnedAt(NOW, ROW, { proof: { from: day(4), tickets: ['3', '2'] } }));
  });

  it.each([
    [2, 2],
    [6, 4],
  ])('earns by a score of day %d and a row of day 4, and the proof goes back to day %d', (scored, from) => {
    // ARRANGE
    const facts = factsOf({ bar: BOTH, seen: { row: FULL }, facts: measured(scoreAt(day(scored))) });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'earned', proof: { from: day(from), tickets: ['3', '2'] } });
  });

  it('writes down why a part fell', () => {
    // ARRANGE
    const facts = factsOf({
      ...{ bar: ROW, seen: { verdicts: [verdict(7, 'overruled')] } },
      facts: { entries: [earnedAt(day(5), ROW)] },
    });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toEqual(fallenAt(NOW, { why: `a decision on ticket 7 was overruled since ${day(5)}` }));
  });
});

describe('failure cases', () => {
  it.each<[string, Facts]>([
    ['a score that misses', factsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { met: false })) })],
    [
      'two scores of the same moment, of which one misses',
      factsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { met: false }), scoreAt(day(4))) }),
    ],
    [
      'an older score that met its bar and a newer one that misses',
      factsOf({ bar: SCORE, facts: measured(scoreAt(day(4)), scoreAt(day(5), { met: false })) }),
    ],
    ['another score', factsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { score: 'checks' })) })],
    [
      'a score file that cannot be read',
      factsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), problems: { labels: ['broken'] } } }),
    ],
    [
      'a ledger with a broken entry',
      factsOf({
        bar: SCORE,
        facts: { ...measured(scoreAt(day(4))), brokenEntries: [{ file: 'f', problem: 'is broken' }] },
      }),
    ],
    ['a row that is too short', factsOf({ bar: ROW, seen: { row: { ...FULL, tickets: ['1'] } } })],
    ['a row that cannot be read', factsOf({ bar: ROW, seen: { row: { ...FULL, unread: 'ticket 7' } } })],
    [
      'a row with a record that cannot be read',
      factsOf({ bar: ROW, seen: { row: FULL }, facts: { unreadable: [{ file: 'f', problem: 'is broken' }] } }),
    ],
    ['a full row without the score', factsOf({ bar: BOTH, seen: { row: FULL } })],
    ['a score without the full row', factsOf({ bar: BOTH, facts: measured(scoreAt(day(4))) })],
    [
      'a score that started before the last fall',
      factsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), entries: [fallenAt(day(5))] } }),
    ],
    [
      'a score that started in the moment of the last fall',
      factsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(5))), entries: [fallenAt(day(5))] } }),
    ],
    [
      'a bar that is already written down as met',
      factsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), entries: [earnedAt(day(12), SCORE)] } }),
    ],
  ])('writes nothing for %s', (_name, facts) => {
    // ARRANGE
    const given = facts;
    // ACT
    const actual = due(given);
    // ASSERT
    expect(actual).toBeUndefined();
  });

  const switchedOn = (seen: Partial<Facts['seen'][string]>, facts: Partial<Facts> = {}) =>
    factsOf({ bar: KEPT, seen, facts: { entries: [earnedAt(day(5), KEPT)], ...facts } });

  const twice = [verdict(1, 'overruled'), verdict(2, 'overruled')];

  it.each<[string, Facts]>([
    ['a ticket cannot be read', switchedOn({ verdicts: twice, unread: 'ticket 9' })],
    ['a record cannot be read', switchedOn({ verdicts: twice }, { unreadable: [{ file: 'f', problem: 'broken' }] })],
    [
      'a score cannot be read, which may be a newer one',
      switchedOn({}, { ...measured(scoreAt(day(4), { met: false })), problems: { labels: ['broken'] } }),
    ],
    ['the overrulings are of another version', switchedOn({ verdicts: twice.map(ofAnotherModel) })],
    ['as many were overruled as the bar allows', switchedOn({ verdicts: twice.slice(1) })],
  ])('writes no fall down when %s', (_name, facts) => {
    // ARRANGE
    const given = facts;
    // ACT
    const actual = due(given);
    // ASSERT
    expect(actual).toBeUndefined();
  });
});

function ofAnotherModel(each: PartVerdict): PartVerdict {
  return { ...each, version: { ...each.version, model: 'm2' } };
}

describe('edge cases', () => {
  const fieldPart = (type: Verdict, domain: Verdict) => {
    const verdicts = [1, 2].map((ticket) => verdict(ticket, 'overruled', { fields: { type, domain } }));
    const part = { moves: undefined, fields: ['type', 'domain'] } as Partial<TriageConfig['parts'][string]>;
    return factsOf({ bar: KEPT, part, seen: { verdicts }, facts: { entries: [earnedAt(day(5), KEPT)] } });
  };

  it('counts the overrulings of each field on its own', () => {
    // ARRANGE
    const facts = [fieldPart('overruled', 'confirmed'), fieldPart('open', 'overruled'), fieldPart('open', 'open')];
    // ACT
    const actual = facts.map((each) => due(each));
    // ASSERT
    const why = (field: string) => `${field}: 2 of the last 2 decisions were overruled since ${day(5)}, more than 1`;
    expect(actual).toEqual([fallenAt(NOW, { why: why('type') }), fallenAt(NOW, { why: why('domain') }), undefined]);
  });

  it('falls by an overruling that was read although another ticket cannot be read', () => {
    // ARRANGE
    const facts = factsOf({
      ...{ bar: ROW, seen: { verdicts: [verdict(7, 'overruled')], unread: 'ticket 9' } },
      facts: { entries: [earnedAt(day(5), ROW)] },
    });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual?.kind).toBe('fallen');
  });

  it('falls by the newest score, also when it is older than since', () => {
    // ARRANGE
    const facts = factsOf({
      bar: SCORE,
      facts: { ...measured(scoreAt(day(4)), scoreAt(day(6), { met: false })), entries: [earnedAt(day(5), SCORE)] },
    });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual?.kind).toBe('fallen');
  });

  it.each([
    ['after the bar was met', day(6)],
    ['after the score that met the bar', '2026-12-04T12:00:00.000Z'],
    ['in the moment of the score that met the bar', day(4)],
  ])('falls by a score that missed %s, also when a later one met it', (_name, at) => {
    // ARRANGE
    const scores = measured(scoreAt(at, { met: false }), scoreAt(day(4)), scoreAt(day(8)));
    const proof = { from: day(4), score: { at: day(4), progress: 'all' } };
    const facts = factsOf({ bar: SCORE, facts: { ...scores, entries: [earnedAt(day(5), SCORE, { proof })] } });
    // ACT
    const actual = due(facts);
    // ASSERT
    const why = `a label score of this version, of ${at}, missed its bar: all`;
    expect(actual).toEqual(fallenAt(NOW, { why }));
  });

  it('does not fall by a score that missed before the score that met the bar', () => {
    // ARRANGE
    const scores = measured(scoreAt(day(3), { met: false }), scoreAt(day(4)));
    const facts = factsOf({ bar: SCORE, facts: { ...scores, entries: [earnedAt(day(5), SCORE)] } });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('earns again by proof from after the last fall', () => {
    // ARRANGE
    const entries = [earnedAt(day(2), SCORE), fallenAt(day(5))];
    const facts = factsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(6))), entries } });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'earned', at: NOW });
  });
});
