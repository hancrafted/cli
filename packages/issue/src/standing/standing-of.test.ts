import { describe, expect, it } from 'vitest';
import type { BarConfig, TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import type { PartVerdict, Verdict, Version } from '../record/verdict.types.ts';
import { standingOf } from './standing-of.pure.ts';
import type { Facts, ScoreOfVersion } from './standing.types.ts';

const SINCE = '2026-12-10T00:00:00Z';

const BEFORE = '2026-12-01T00:00:00Z';

const AFTER = '2026-12-20T00:00:00Z';

const VERSION: Version = { agent: 'copilot', model: 'm1', effort: null, skillHash: 's', fieldsHash: 'f' };

const KEEPS = { of: 40, least: 38 };

const BARS = {
  none: undefined,
  score: { score: 'labels' },
  confirmed: { confirmed: 3 },
  both: { score: 'checks', confirmed: 3 },
  kept: { score: 'labels', keeps: KEEPS },
} as const satisfies Record<string, BarConfig | undefined>;

const SCORES = [
  'met before since',
  'missed before since',
  'met only after since',
  'met by another model',
  'met on another set',
  'not measured',
] as const;

interface Situation {
  readonly step: 1 | 2;
  readonly model: string | null;
  readonly bar: keyof typeof BARS;
  readonly score: (typeof SCORES)[number];
  readonly confirmedBefore: number;
  readonly overruledSince: number;
  readonly isHeld: boolean;
  readonly isUnread: boolean;
  readonly isLower: boolean;
}

const measuredAs = (
  score: 'labels' | 'checks',
  state: Situation['score'],
  version: Version,
): readonly ScoreOfVersion[] => {
  if (state === 'not measured') return [];
  const earned: ScoreOfVersion = { score, version, setHash: 'set', at: BEFORE, met: true, progress: 'all' };
  const changes: Readonly<Record<Situation['score'], Partial<ScoreOfVersion>>> = {
    'met before since': {},
    'missed before since': { met: false },
    'met only after since': { at: AFTER },
    'met by another model': { version: { ...version, model: 'other' } },
    'met on another set': { setHash: 'another' },
    'not measured': {},
  };
  return [{ ...earned, ...changes[state] }];
};

const verdict = (ticket: number, found: Verdict, changes: Partial<PartVerdict> = {}): PartVerdict => ({
  ...{ decision: `${ticket}`, ticket: String(ticket), part: 'closing', version: VERSION },
  ...{ time: AFTER, verdict: found },
  ...changes,
});

const many = (found: Verdict, { count, first, time = AFTER }: { count: number; first: number; time?: string }) =>
  Array.from({ length: count }, (_, index) => verdict(first + index, found, { time }));

const MOVE = { id: 'move', ticket: '900', to: 'done', when: 'solved' as const, at: AFTER, made: true as const };

const partsOf = ({ bar: name, step, isLower }: Situation) => {
  const bar = BARS[name];
  return {
    labels: { fields: ['type'], step: 1 },
    closing: {
      ...{ moves: ['done'], step },
      ...(step === 2 ? { since: SINCE } : {}),
      ...(bar === undefined ? {} : { bar }),
      ...(isLower ? { after: ['labels'] } : {}),
    },
  };
};

const measuredIn = ({ bar: name, score }: Situation): Facts['measured'] => {
  const bar = BARS[name];
  return bar !== undefined && 'score' in bar ? measuredAs(bar.score, score, { ...VERSION, model: 'm1' }) : [];
};

const RECORDS = {
  intents: [],
  unreadable: [],
  decisions: [{ id: 'move', ticket: '900', written: { labels: [], move: MOVE } }],
} as unknown as Facts['records'];

const HELD = [{ move: MOVE, landed: Date.parse(AFTER), reversal: { at: 0, what: 'was reopened' } }];

function factsOf(given: Situation): Facts {
  const version = { ...VERSION, model: given.model };
  const config = { ...evidenceDocument(configDocument()), parts: partsOf(given) } as unknown as TriageConfig;
  const own = (found: PartVerdict) => ({ ...found, version });
  return {
    ...{ config, version, records: RECORDS, measured: measuredIn(given) },
    setHashes: { labels: 'set', checks: 'set' },
    problems: [],
    verdicts: [
      ...many('confirmed', { count: given.confirmedBefore, first: 1, time: BEFORE }).map(own),
      ...many('overruled', { count: given.overruledSince, first: 100 }).map(own),
    ],
    settled: given.isHeld ? HELD : [],
    ...(given.isUnread ? { unread: 'gh did not answer' } : {}),
  };
}

const HAS_SCORE: readonly string[] = ['score', 'both', 'kept'];

const HAS_ROW: readonly string[] = ['confirmed', 'both'];

const isEarned = ({ bar, score, confirmedBefore }: Situation): boolean => {
  const isEarnedByScore = !HAS_SCORE.includes(bar) || score === 'met before since';
  return isEarnedByScore && (!HAS_ROW.includes(bar) || confirmedBefore >= 3);
};

const isStanding = ({ bar, overruledSince, isHeld, isUnread, isLower }: Situation): boolean => {
  const tolerated = bar === 'kept' ? 2 : 0;
  return overruledSince <= tolerated && ![isHeld, isUnread, isLower].includes(true);
};

const actsByItself = (given: Situation): boolean =>
  [given.step === 2, given.model === 'm1', given.bar !== 'none', isEarned(given), isStanding(given)].every(Boolean);

type Choices = { readonly [Key in keyof Situation]: readonly Situation[Key][] };

const CHOICES: Choices = {
  step: [1, 2],
  model: ['m1', 'auto', null],
  bar: Object.keys(BARS) as (keyof typeof BARS)[],
  score: SCORES,
  confirmedBefore: [2, 3],
  overruledSince: [0, 1, 3],
  isHeld: [false, true],
  isUnread: [false, true],
  isLower: [false, true],
};

const everySituation = (): readonly Situation[] =>
  Object.entries(CHOICES).reduce<readonly object[]>(
    (all, [key, values]) =>
      all.flatMap((each) => (values as readonly unknown[]).map((value) => ({ ...each, [key]: value }))),
    [{}],
  ) as readonly Situation[];

const EARNED: Situation = {
  ...{ step: 2, model: 'm1', bar: 'both', score: 'met before since', confirmedBefore: 3 },
  ...{ overruledSince: 0, isHeld: false, isUnread: false, isLower: false },
};

const whyOf = (changes: Partial<Situation>) => standingOf('closing', factsOf({ ...EARNED, ...changes })).why;

describe('success cases', () => {
  it('gives step 2 in exactly the situations of the second formulation of the rule', () => {
    // ARRANGE
    const situations = everySituation();
    // ACT
    const differing = situations.filter(
      (each) => (standingOf('closing', factsOf(each)).now === 2) !== actsByItself(each),
    );
    // ASSERT
    expect([situations.length, differing]).toEqual([8640, []]);
  });

  it('says a reason whenever the step that counts is lower than the configured one', () => {
    // ARRANGE
    const situations = everySituation().filter(({ step }) => step === 2);
    // ACT
    const silent = situations.filter((each) => {
      const { now, why } = standingOf('closing', factsOf(each));
      return (now === 1) !== why.length > 0;
    });
    // ASSERT
    expect(silent).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each<[Partial<Situation>, string]>([
    [{ model: 'auto' }, 'the model is not known; a run with --model names it'],
    [{ bar: 'none' }, 'the config names no bar for it'],
    [{ score: 'met by another model' }, 'the check score that met its bar had another model than now'],
    [{ score: 'met on another set' }, "the check score that met its bar was measured on another set than today's"],
    [{ score: 'met only after since' }, `this version met the check score only after ${SINCE}, so set a new since`],
    [{ score: 'missed before since' }, `the newest check score of this version before ${SINCE} missed its bar: all`],
    [{ score: 'not measured' }, "no check score of this version on today's set is measured"],
    [{ confirmedBefore: 2 }, `2 of 3 tickets of this version were confirmed in a row before ${SINCE}`],
    [{ overruledSince: 1 }, `a decision on ticket 100 was overruled since ${SINCE}`],
    [{ isHeld: true }, 'ticket 900, which triage moved to done, was reopened'],
    [{ isUnread: true }, 'the verdicts cannot be read: gh did not answer'],
    [{ isLower: true }, 'it comes after labels, which counts as step 1'],
  ])('says why with %o', (changes, reason) => {
    // ARRANGE
    const situation = changes;
    // ACT
    const actual = whyOf(situation);
    // ASSERT
    expect(actual).toEqual([reason]);
  });

  it('says that nobody knows whether a part fell back that tolerates overrulings', () => {
    // ARRANGE
    const situation = { bar: 'kept', isUnread: true } as const;
    // ACT
    const actual = whyOf(situation);
    // ASSERT
    expect(actual).toEqual(['the verdicts cannot be read: gh did not answer, so it is unknown whether it fell back']);
  });

  it('shows the confirmations as unknown without the verdicts, and never as 0', () => {
    // ARRANGE
    const facts = factsOf({ ...EARNED, isUnread: true });
    // ACT
    const actual = standingOf('closing', facts).confirmed;
    // ASSERT
    expect(actual).toBe('unknown');
  });
});

describe('edge cases', () => {
  const keptWith = (verdicts: readonly PartVerdict[], fields: readonly string[] = []) => {
    const facts = factsOf({ ...EARNED, bar: 'kept' });
    const closing = { ...facts.config.parts.closing, moves: undefined, fields };
    const config = { ...facts.config, parts: { closing } } as unknown as TriageConfig;
    return standingOf('closing', { ...facts, config, verdicts });
  };

  const byField = (first: number, type: Verdict, domain: Verdict) =>
    [first, first + 1].map((ticket) =>
      verdict(ticket, type === 'overruled' ? type : domain, { fields: { type, domain } }),
    );

  it('counts the overrulings of each field on its own', () => {
    // ARRANGE
    const verdicts = [...byField(1, 'overruled', 'confirmed'), ...byField(3, 'confirmed', 'overruled')];
    // ACT
    const actual = keptWith(verdicts, ['type', 'domain']);
    // ASSERT
    expect([actual.now, actual.overruled.map(({ overruled, of }) => [overruled, of])]).toEqual([
      2,
      [
        [2, 4],
        [2, 4],
      ],
    ]);
  });

  it('keeps a field of a ticket overruled when a later decision on it is confirmed', () => {
    // ARRANGE
    const verdicts = [
      verdict(1, 'overruled', { time: AFTER, fields: { type: 'overruled' } }),
      verdict(1, 'confirmed', { time: '2026-12-21T00:00:00Z', fields: { type: 'confirmed' } }),
    ];
    // ACT
    const actual = keptWith(verdicts, ['type']);
    // ASSERT
    expect(actual.overruled).toEqual([{ field: 'type', overruled: 1, of: 1, allowed: 2 }]);
  });

  it('counts only the newest 40 decided tickets', () => {
    // ARRANGE
    const verdicts = [
      ...many('overruled', { count: 3, first: 1 }),
      ...many('confirmed', { count: 40, first: 10, time: '2026-12-21T00:00:00Z' }),
    ];
    // ACT
    const actual = keptWith(verdicts);
    // ASSERT
    expect([actual.now, actual.overruled]).toEqual([2, [{ overruled: 0, of: 40, allowed: 2 }]]);
  });

  it('counts a ticket once, as overruled when any of its decisions since since is', () => {
    // ARRANGE
    const verdicts = [1, 2, 3].flatMap(() => [verdict(1, 'overruled'), verdict(1, 'confirmed')]);
    // ACT
    const actual = keptWith(verdicts);
    // ASSERT
    expect(actual.overruled).toEqual([{ overruled: 1, of: 1, allowed: 2 }]);
  });

  const rowOf = (verdicts: readonly PartVerdict[]) => standingOf('closing', { ...factsOf(EARNED), verdicts }).confirmed;

  it('leaves out open and unknown tickets, and counts four runs on one ticket as one', () => {
    // ARRANGE
    const verdicts = [
      ...many('confirmed', { count: 4, first: 1, time: BEFORE }).map((each) => ({ ...each, ticket: '1' })),
      verdict(2, 'open', { time: BEFORE }),
      verdict(3, 'unknown', { time: BEFORE }),
      verdict(4, 'confirmed', { time: BEFORE }),
    ];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toBe(2);
  });

  it('orders a row by the act of the Maintainer, not by the decision', () => {
    // ARRANGE
    const late = verdict(1, 'overruled', { time: BEFORE, actedAt: Date.parse('2026-12-09T00:00:00Z') });
    const verdicts = [late, ...many('confirmed', { count: 3, first: 2, time: '2026-12-05T00:00:00Z' })];
    // ACT
    const actual = rowOf(verdicts);
    // ASSERT
    expect(actual).toBe(0);
  });

  it('keeps what was earned when an old decision is overruled after since', () => {
    // ARRANGE
    const facts = factsOf(EARNED);
    const late = verdict(50, 'overruled', { time: BEFORE, actedAt: Date.parse(AFTER) });
    // ACT
    const actual = standingOf('closing', { ...facts, verdicts: [...facts.verdicts, late] });
    // ASSERT
    expect(actual.now).toBe(2);
  });

  it.each([
    ['set no label itself, so the old overruling does not count again', false, 2],
    ['set a label itself, which was removed', true, 1],
  ])('judges a ticket that was triaged again after since and %s', (_name, setLabels, now) => {
    // ARRANGE
    const facts = factsOf(EARNED);
    const again = [verdict(50, 'overruled', { time: BEFORE }), verdict(50, 'overruled', { setLabels, fields: {} })];
    // ACT
    const actual = standingOf('closing', { ...facts, verdicts: [...facts.verdicts, ...again] });
    // ASSERT
    expect(actual.now).toBe(now);
  });

  it('ends a row at a ticket that cannot be read', () => {
    // ARRANGE
    const unread = verdict(9, 'unknown', { time: '2026-12-05T00:00:00Z', unread: true });
    // ACT
    const actual = rowOf([...many('confirmed', { count: 3, first: 1, time: BEFORE }), unread]);
    // ASSERT
    expect(actual).toBe(0);
  });

  it('falls for a field part although a move on the same ticket holds another part', () => {
    // ARRANGE
    const facts = factsOf({ ...EARNED, isHeld: true });
    const concern = { fields: ['concern'], step: 2, since: SINCE, bar: { confirmed: 3 } } as const;
    const config = { ...facts.config, parts: { ...facts.config.parts, concern } };
    const rows = [...facts.verdicts, verdict(900, 'overruled')].map((each) => ({ ...each, part: 'concern' }));
    // ACT
    const actual = standingOf('concern', { ...facts, config, verdicts: rows });
    // ASSERT
    expect(actual.why).toContain(`a decision on ticket 900 was overruled since ${SINCE}`);
  });

  const withMeasured = (measured: Facts['measured']) =>
    standingOf('closing', { ...factsOf({ ...EARNED, bar: 'score' }), measured });

  it('takes no result of another score', () => {
    // ARRANGE
    const measured = measuredAs('checks', 'met before since', VERSION);
    // ACT
    const actual = withMeasured(measured);
    // ASSERT
    expect(actual.now).toBe(1);
  });

  it('goes by the newest result before since', () => {
    // ARRANGE
    const measured = measuredAs('labels', 'met before since', VERSION);
    const missed = measured.map((each) => ({ ...each, met: false, at: '2026-12-05T00:00:00Z' }));
    // ACT
    const actual = withMeasured([...missed, ...measured]);
    // ASSERT
    expect(actual.now).toBe(1);
  });

  it('does not count an overruling of before since against a part that tolerates some', () => {
    // ARRANGE
    const verdicts = many('overruled', { count: 5, first: 1, time: BEFORE });
    // ACT
    const actual = keptWith(verdicts);
    // ASSERT
    expect(actual.overruled).toEqual([{ overruled: 0, of: 0, allowed: 2 }]);
  });

  it('says a held ticket once', () => {
    // ARRANGE
    const facts = factsOf({ ...EARNED, isHeld: true });
    // ACT
    const actual = standingOf('closing', { ...facts, verdicts: [...facts.verdicts, verdict(900, 'overruled')] });
    // ASSERT
    expect(actual.why).toEqual(['ticket 900, which triage moved to done, was reopened']);
  });

  it('judges neither the row nor a fall from verdicts that could not all be read', () => {
    // ARRANGE
    const situation = { confirmedBefore: 2, overruledSince: 1, isUnread: true } as const;
    // ACT
    const actual = whyOf(situation);
    // ASSERT
    expect(actual).toEqual(['the verdicts cannot be read: gh did not answer']);
  });

  it('holds no part without a score bar back for a label score that cannot be read', () => {
    // ARRANGE
    const facts = factsOf({ ...EARNED, bar: 'confirmed' });
    // ACT
    const actual = standingOf('closing', { ...facts, problems: ['the label scores cannot be read'] });
    // ASSERT
    expect(actual.now).toBe(2);
  });

  it('says nothing about a part on step 1 that could be switched on', () => {
    // ARRANGE
    const facts = factsOf({ ...EARNED, step: 1, confirmedBefore: 2 });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect([actual.now, actual.why]).toEqual([1, []]);
  });

  it('takes no confirmation for one of before since when its decision is from after it', () => {
    // ARRANGE
    const skewed = many('confirmed', { count: 3, first: 1 }).map((each) => ({ ...each, actedAt: Date.parse(BEFORE) }));
    // ACT
    const actual = standingOf('closing', { ...factsOf(EARNED), verdicts: skewed });
    // ASSERT
    expect(actual.now).toBe(1);
  });

  it('ends for two parts that come after each other', () => {
    // ARRANGE
    const facts = factsOf(EARNED);
    const part = { ...facts.config.parts.closing, bar: { score: 'labels' }, moves: [] };
    const parts = { closing: { ...part, after: ['ready'] }, ready: { ...part, after: ['closing'] } };
    const measured = measuredAs('labels', 'met before since', VERSION);
    // ACT
    const actual = standingOf('closing', { ...facts, measured, config: { ...facts.config, parts } as TriageConfig });
    // ASSERT
    expect(actual.now).toBe(2);
  });
});
