import { describe, expect, it } from 'vitest';
import type { BarConfig, PartConfig, TriageConfig } from '../config/config.types.ts';
import { day, earnedAt, partFactsOf, fallenAt, NOW, scoreAt, verdict } from '../fixtures/ledger-fixtures.pure.ts';
import type { PartVerdict, Verdict } from '../record/verdict.types.ts';
import { dueEntry } from './due-entry.pure.ts';
import type { PartFacts } from './standing.types.ts';

const SCORE: BarConfig = { score: 'labels' };

const ROW: BarConfig = { confirmed: 2 };

const BOTH: BarConfig = { score: 'labels', confirmed: 2 };

const KEPT: BarConfig = { score: 'labels', keeps: { of: 3, least: 2 } };

const FULL = { tickets: ['3', '2', '1'], from: day(4) };

const due = (facts: PartFacts) => dueEntry(facts, 'closing', NOW);

const measured = (...scores: PartFacts['measured'][number][]) => ({ measured: scores });

describe('success cases', () => {
  it('earns by a score that meets its bar', () => {
    // ARRANGE
    const facts = partFactsOf({ bar: SCORE, facts: measured(scoreAt(day(4))) });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toEqual(earnedAt(NOW, SCORE, { proof: { from: day(4), score: { at: day(4), progress: 'all' } } }));
  });

  it('earns by a full row, and names the tickets that the bar needed', () => {
    // ARRANGE
    const facts = partFactsOf({ bar: ROW, seen: { row: FULL } });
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
    const facts = partFactsOf({ bar: BOTH, seen: { row: FULL }, facts: measured(scoreAt(day(scored))) });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'earned', proof: { from: day(from), tickets: ['3', '2'] } });
  });

  it('writes down why a part fell', () => {
    // ARRANGE
    const facts = partFactsOf({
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
  it.each<[string, PartFacts]>([
    ['a score that misses', partFactsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { met: false })) })],
    [
      'two scores of the same moment, of which one misses',
      partFactsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { met: false }), scoreAt(day(4))) }),
    ],
    [
      'an older score that met its bar and a newer one that misses',
      partFactsOf({ bar: SCORE, facts: measured(scoreAt(day(4)), scoreAt(day(5), { met: false })) }),
    ],
    ['another score', partFactsOf({ bar: SCORE, facts: measured(scoreAt(day(4), { score: 'checks' })) })],
    [
      'a score file that cannot be read',
      partFactsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), problems: { labels: ['broken'] } } }),
    ],
    [
      'a ledger with a broken entry',
      partFactsOf({
        bar: SCORE,
        facts: { ...measured(scoreAt(day(4))), brokenEntries: [{ file: 'f', problem: 'is broken' }] },
      }),
    ],
    ['a row that is too short', partFactsOf({ bar: ROW, seen: { row: { ...FULL, tickets: ['1'] } } })],
    ['a row that cannot be read', partFactsOf({ bar: ROW, seen: { row: { ...FULL, unread: 'ticket 7' } } })],
    [
      'a row with a record that cannot be read',
      partFactsOf({ bar: ROW, seen: { row: FULL }, facts: { unreadable: [{ file: 'f', problem: 'is broken' }] } }),
    ],
    ['a full row without the score', partFactsOf({ bar: BOTH, seen: { row: FULL } })],
    ['a score without the full row', partFactsOf({ bar: BOTH, facts: measured(scoreAt(day(4))) })],
    [
      'a score that started before the last fall',
      partFactsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), entries: [fallenAt(day(5))] } }),
    ],
    [
      'a score that started in the moment of the last fall',
      partFactsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(5))), entries: [fallenAt(day(5))] } }),
    ],
    [
      'a bar that is already written down as met',
      partFactsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(4))), entries: [earnedAt(day(12), SCORE)] } }),
    ],
  ])('writes nothing for %s', (_name, facts) => {
    // ARRANGE
    const given = facts;
    // ACT
    const actual = due(given);
    // ASSERT
    expect(actual).toBeUndefined();
  });

  const switchedOn = (seen: Partial<PartFacts['seen'][string]>, facts: Partial<PartFacts> = {}) =>
    partFactsOf({ bar: KEPT, seen, facts: { entries: [earnedAt(day(5), KEPT)], ...facts } });

  const twice = [verdict(1, 'overruled'), verdict(2, 'overruled')];

  it.each<[string, PartFacts]>([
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

const SECOND = 1000;

const proven = Date.parse(day(8));

const metBefore = (seen: Partial<PartFacts['seen'][string]>, bar: BarConfig, part: Partial<PartConfig> = {}) => {
  const [other, today] = [
    earnedAt(day(2), bar, { bar: 'another' }),
    earnedAt(day(9), bar, { proof: { from: day(8) } }),
  ];
  return partFactsOf({ bar, part, seen, facts: { entries: [other, today] } });
};

const overruledAt = (actedAt: number, numbers = [7]) =>
  numbers.map((ticket) => verdict(ticket, 'overruled', { time: day(3), actedAt }));

const reversedAt = (at: number) => [
  {
    move: { id: 'move', ticket: '7', to: 'done', guard: 'solved' as const, at: day(3), made: true as const },
    landed: Date.parse(day(3)),
    reversal: { at, what: 'was reopened' },
  },
];

const FALLS_AT: readonly (readonly [string, (at: number) => PartFacts])[] = [
  ['one overruled decision', (at) => metBefore({ verdicts: overruledAt(at) }, ROW)],
  ['too many overruled decisions', (at) => metBefore({ verdicts: overruledAt(at, [7, 8]) }, KEPT)],
  ['a move that was taken back', (at) => metBefore({ settled: reversedAt(at) }, ROW)],
];

describe('edge cases', () => {
  const fieldPart = (type: Verdict, domain: Verdict) => {
    const verdicts = [1, 2].map((ticket) => verdict(ticket, 'overruled', { fields: { type, domain } }));
    const part = { transitions: undefined, fields: ['type', 'domain'] } as Partial<TriageConfig['parts'][string]>;
    return partFactsOf({ bar: KEPT, part, seen: { verdicts }, facts: { entries: [earnedAt(day(5), KEPT)] } });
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
    const facts = partFactsOf({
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
    const facts = partFactsOf({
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
    const facts = partFactsOf({ bar: SCORE, facts: { ...scores, entries: [earnedAt(day(5), SCORE, { proof })] } });
    // ACT
    const actual = due(facts);
    // ASSERT
    const why = `a label score of this version, of ${at}, missed its bar: all`;
    expect(actual).toEqual(fallenAt(NOW, { why }));
  });

  it('does not fall by a score that missed before the score that met the bar', () => {
    // ARRANGE
    const scores = measured(scoreAt(day(3), { met: false }), scoreAt(day(4)));
    const facts = partFactsOf({ bar: SCORE, facts: { ...scores, entries: [earnedAt(day(5), SCORE)] } });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('earns again by proof from after the last fall', () => {
    // ARRANGE
    const entries = [earnedAt(day(2), SCORE), fallenAt(day(5))];
    const facts = partFactsOf({ bar: SCORE, facts: { ...measured(scoreAt(day(6))), entries } });
    // ACT
    const actual = due(facts);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'earned', at: NOW });
  });

  it.each(FALLS_AT)('counts %s from before the bar of today unless its proof is clearly newer', (_name, factsAt) => {
    // ARRANGE
    const times = [proven - 3 * SECOND, proven - 2 * SECOND, proven, proven + SECOND];
    // ACT
    const actual = times.map((time) => due(factsAt(time))?.kind);
    // ASSERT
    expect(actual).toEqual([undefined, 'fallen', 'fallen', 'fallen']);
  });

  it('counts an overruled decision from before the bar of today when nobody can say when it was overruled', () => {
    // ARRANGE
    const verdicts = [verdict(7, 'overruled', { time: day(3) })];
    // ACT
    const actual = [
      metBefore({ verdicts }, ROW),
      metBefore({ verdicts }, { confirmed: 2, keeps: { of: 1, least: 1 } }),
    ];
    // ASSERT
    expect(actual.map((facts) => due(facts)?.kind)).toEqual(['fallen', 'fallen']);
  });

  it('writes a fall down before a new bar is met, also for a part on step 1 that never had a since', () => {
    // ARRANGE
    const part = { step: 1 as const, since: undefined };
    const entries = [earnedAt(day(2), KEPT, { bar: 'another' })];
    const seen = { verdicts: overruledAt(proven, [7, 8]) };
    const older = partFactsOf({ bar: KEPT, part, seen, facts: { ...measured(scoreAt(day(4))), entries } });
    const newer = partFactsOf({ bar: KEPT, part, seen, facts: { ...measured(scoreAt(day(9))), entries } });
    // ACT
    const actual = [due(older)?.kind, due(newer)?.kind];
    // ASSERT
    expect(actual).toEqual(['fallen', 'earned']);
  });
});
