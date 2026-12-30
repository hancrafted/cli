import { describe, expect, it } from 'vitest';
import type { BarConfig, TriageConfig } from '../config/config.types.ts';
import {
  day,
  earnedAt,
  partFactsOf,
  fallenAt,
  NOW,
  scoreAt,
  SINCE,
  verdict,
  VERSION,
} from '../fixtures/ledger-fixtures.pure.ts';
import { dueEntry } from './due-entry.pure.ts';
import type { LedgerEntry } from './ledger.types.ts';
import { fallenBack, standingOf, standingsOf, unsureParts, withStepsNow } from './standing-of.pure.ts';
import type { PartFacts } from './standing.types.ts';

const ROW: BarConfig = { confirmed: 3 };

const BARS = {
  none: undefined,
  score: { score: 'labels' },
  row: ROW,
  both: { score: 'labels', confirmed: 3 },
  kept: { score: 'labels', keeps: { of: 3, least: 2 } },
} as const satisfies Record<string, BarConfig | undefined>;

const LEDGERS: Readonly<Record<string, (bar: BarConfig) => readonly LedgerEntry[]>> = {
  empty: () => [],
  'earned before since': (bar) => [earnedAt(day(5), bar)],
  'earned after since': (bar) => [earnedAt(day(12), bar)],
  'earned at since': (bar) => [earnedAt(SINCE, bar)],
  'fell after it was earned': (bar) => [earnedAt(day(5), bar), fallenAt(day(6))],
  'earned again after a fall': (bar) => [fallenAt(day(3)), earnedAt(day(5), bar)],
  'earned after a fall by older proof': (bar) => [fallenAt(day(3)), earnedAt(day(5), bar, { proof: { from: day(2) } })],
  'earned by proof of the moment of the fall': (bar) => [
    fallenAt(day(3)),
    earnedAt(day(5), bar, { proof: { from: day(3) } }),
  ],
  'fell, read in another order': (bar) => [
    fallenAt(day(6)),
    fallenAt(day(3)),
    earnedAt(day(5), bar, { proof: { from: day(4) } }),
  ],
  'earned by another model': (bar) => [earnedAt(day(5), bar, { version: { ...VERSION, model: 'm2' } })],
  'earned with another bar': (bar) => [earnedAt(day(5), bar, { bar: 'another' })],
  'earned on another set': (bar) => [earnedAt(day(5), bar, { setHash: 'another' })],
  'earned by another part': (bar) => [earnedAt(day(5), bar, { part: 'ready' })],
  'another model fell': (bar) => [earnedAt(day(5), bar), fallenAt(day(6), { version: { ...VERSION, model: 'm2' } })],
  'another part fell': (bar) => [earnedAt(day(5), bar), fallenAt(day(6), { part: 'ready' })],
};

const EARNED_ONLY_BEFORE = ['earned with another bar', 'earned on another set'];

const ON_STEP_TWO = ['earned before since', 'earned again after a fall', 'another model fell', 'another part fell'];

interface Situation {
  readonly step: 1 | 2;
  readonly model: string | null;
  readonly bar: keyof typeof BARS;
  readonly ledger: string;
  readonly overruled: number;
  readonly newestScore: 'none' | 'met' | 'missed';
  readonly trouble: 'none' | 'unread' | 'record' | 'entry' | 'score' | 'unwritten' | 'lower' | 'reopened' | 'doubt';
}

const MOVE = { id: 'move', ticket: '900', to: 'done', guard: 'solved' as const, at: day(15), made: true as const };

const BROKEN = { file: '/data/x.json', problem: 'is not valid JSON' };

const TROUBLES: Readonly<
  Record<Situation['trouble'], { facts?: Partial<PartFacts>; seen?: Partial<PartFacts['seen'][string]> }>
> = {
  none: {},
  unread: { seen: { unread: 'ticket 7 cannot be read' } },
  record: { facts: { unreadable: [BROKEN] } },
  entry: { facts: { brokenEntries: [BROKEN] } },
  score: { facts: { problems: { labels: ['a label score cannot be read'] } } },
  unwritten: { seen: { unwritten: 'it no longer holds, which cannot be written down' } },
  lower: {},
  reopened: {
    seen: { settled: [{ move: MOVE, landed: Date.parse(day(15)), reversal: { at: 0, what: 'was reopened' } }] },
  },
  doubt: { seen: { settled: [{ move: MOVE, problem: 'saw an act of which nobody can tell' }] } },
};

const LOWER = { part: { after: ['labels'] }, parts: { labels: { fields: ['type'], step: 1 as const } } };

const entriesOf = ({ ledger, bar }: Situation) => LEDGERS[ledger]?.(BARS[bar] ?? ROW);

const scoresOf = ({ newestScore }: Situation) =>
  newestScore === 'none' ? [] : [scoreAt(day(4), { met: newestScore === 'met' })];

function seedOf(given: Situation): PartFacts {
  const { facts, seen } = TROUBLES[given.trouble];
  const { part, parts } = given.trouble === 'lower' ? LOWER : { part: {}, parts: {} };
  const version = { ...VERSION, model: given.model };
  const verdicts = Array.from({ length: given.overruled }, (_, index) => verdict(index + 1, 'overruled', { version }));
  return partFactsOf({
    ...{ bar: BARS[given.bar], part: { step: given.step, ...part }, parts },
    seen: { verdicts, ...seen },
    facts: { version, entries: entriesOf(given), measured: scoresOf(given), ...facts },
  });
}

function judged(facts: PartFacts) {
  const entry = dueEntry(facts, 'closing', NOW);
  const entries = entry === undefined ? facts.entries : [...facts.entries, entry];
  return { entry, ...standingOf('closing', { ...facts, entries }) };
}

const holds = ({ bar, overruled, newestScore, trouble }: Situation): boolean => {
  const isFine = overruled <= (bar === 'kept' ? 1 : 0);
  const isScoreFine = bar === 'row' ? trouble === 'score' : newestScore !== 'missed';
  return isFine && (trouble === 'none' ? bar === 'row' || isScoreFine : bar === 'row' && isScoreFine);
};

const actsByItself = (given: Situation): boolean => {
  const { step, model, bar, ledger } = given;
  const isEarned = ON_STEP_TWO.includes(ledger);
  return step === 2 && model === 'm1' && bar !== 'none' && isEarned && holds(given);
};

type Choices = { readonly [Key in keyof Situation]: readonly Situation[Key][] };

const CHOICES: Choices = {
  step: [1, 2],
  model: ['m1', 'auto', null],
  bar: Object.keys(BARS) as (keyof typeof BARS)[],
  ledger: Object.keys(LEDGERS),
  overruled: [0, 1, 2],
  newestScore: ['none', 'met', 'missed'],
  trouble: Object.keys(TROUBLES) as Situation['trouble'][],
};

const everySituation = (): readonly Situation[] =>
  Object.entries(CHOICES).reduce<readonly object[]>(
    (all, [key, values]) =>
      all.flatMap((each) => (values as readonly unknown[]).map((value) => ({ ...each, [key]: value }))),
    [{}],
  ) as readonly Situation[];

const GOOD: Situation = {
  ...{ step: 2, model: 'm1', bar: 'both', ledger: 'earned before since' },
  ...{ overruled: 0, newestScore: 'met', trouble: 'none' },
};

const whyOf = (changes: Partial<Situation>) => judged(seedOf({ ...GOOD, ...changes })).why;

describe('success cases', () => {
  it('gives step 2 in exactly the situations of the second formulation of the rule', () => {
    // ARRANGE
    const situations = everySituation();
    // ACT
    const differing = situations.filter((each) => (judged(seedOf(each)).now === 2) !== actsByItself(each));
    // ASSERT
    expect([situations.length, differing]).toEqual([36_450, []]);
  });

  it('says one reason whenever the step that counts is lower than the configured one', () => {
    // ARRANGE
    const situations = everySituation().filter(({ step }) => step === 2);
    // ACT
    const silent = situations.filter((each) => {
      const { now, why } = judged(seedOf(each));
      return why.length !== (now === 1 ? 1 : 0);
    });
    // ASSERT
    expect(silent).toEqual([]);
  });

  it('writes a fall down only for a part that is switched on or met another bar or set before', () => {
    // ARRANGE
    const situations = everySituation();
    // ACT
    const wrong = situations.filter((each) => {
      const { entry } = judged(seedOf(each));
      const isOn = actsByItself({ ...each, overruled: 0, newestScore: 'none', trouble: 'none' });
      const isWatched = isOn || (each.bar !== 'none' && EARNED_ONLY_BEFORE.includes(each.ledger));
      return entry?.kind === 'fallen' && !isWatched;
    });
    // ASSERT
    expect(wrong).toEqual([]);
  });
});

describe('failure cases', () => {
  const fell = (why: string) =>
    `it fell back on ${NOW}: ${why}. It needs a label score that starts after that and meets its bar and 3 tickets confirmed in a row after that, and then a new since`;

  it.each<[Partial<Situation>, string]>([
    [{ model: 'auto' }, 'the model is not known; a run with --model names it by its full name'],
    [{ bar: 'none' }, 'the config names no bar for it'],
    [{ trouble: 'record' }, '/data/x.json is not valid JSON; repair or remove it'],
    [{ trouble: 'entry' }, '/data/x.json is not valid JSON; repair or remove it'],
    [{ trouble: 'score' }, 'a label score cannot be read'],
    [{ trouble: 'unread' }, 'ticket 7 cannot be read'],
    [{ trouble: 'unwritten' }, 'it no longer holds, which cannot be written down'],
    [{ trouble: 'lower' }, 'it comes after labels, which counts as step 1'],
    [{ trouble: 'reopened' }, fell('ticket 900, which triage moved to done, was reopened')],
    [{ trouble: 'doubt' }, 'ticket 900, which triage moved to done, saw an act of which nobody can tell'],
    [{ overruled: 1 }, fell(`a decision on ticket 1 was overruled since ${day(5)}`)],
    [{ newestScore: 'missed' }, fell(`the newest label score of this version, of ${day(4)}, missed its bar: all`)],
    [{ ledger: 'empty', newestScore: 'none' }, "no label score of this version on today's set is measured"],
    [
      { ledger: 'empty', newestScore: 'missed' },
      `the newest label score of this version, of ${day(4)}, missed its bar: all`,
    ],
    [
      { ledger: 'empty' },
      'no row of 3 confirmed tickets of this version is written down on this machine; the summary counts it and writes it down once it is full',
    ],
    [
      { ledger: 'earned after since' },
      `its bar was seen as met only on ${day(12)}, which is not before ${SINCE}, so set a new since`,
    ],
  ])('says why with %o', (changes, reason) => {
    // ARRANGE
    const situation = changes;
    // ACT
    const actual = whyOf(situation);
    // ASSERT
    expect(actual).toEqual([reason]);
  });

  it.each([
    [{ version: { ...VERSION, model: 'm2' } }, 'the label score that met its bar had another model than now'],
    [{ setHash: 'old' }, "the label score that met its bar was measured on another set than today's"],
    [{ notAsToday: 'message' }, 'the label score that met its bar had another message than now'],
  ])('says why a score that met its bar earns nothing: %o', (changes, reason) => {
    // ARRANGE
    const facts = partFactsOf({ bar: BARS.score, facts: { measured: [scoreAt(day(4), changes)] } });
    // ACT
    const actual = judged(facts);
    // ASSERT
    expect([actual.entry, actual.why]).toEqual([undefined, [reason]]);
  });
});

describe('edge cases', () => {
  const UNREAD = 'ticket 7 cannot be read';

  it.each<[Partial<PartFacts['seen'][string]>, number, readonly unknown[]]>([
    [{ unread: UNREAD }, 0, [UNREAD]],
    [{ unread: UNREAD }, 1, [expect.stringMatching(/^1 changed ticket is still to be read: /)]],
    [
      { settled: [{ move: MOVE, isUnread: true, problem: 'cannot be read' }] },
      3,
      [expect.stringMatching(/^3 changed tickets are still to be read: /)],
    ],
    [{}, 3, []],
  ])('says for a part with %o and %d tickets left over: %o', (seen, leftOver, why) => {
    // ARRANGE
    const facts = partFactsOf({ bar: ROW, seen, facts: { entries: [earnedAt(day(5), ROW)], leftOver } });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual.why).toEqual(why);
  });

  it.each<[Partial<PartFacts['seen'][string]>, readonly string[]]>([
    [{ unread: UNREAD }, [`closing fell back: ${UNREAD}`]],
    [{ unwritten: 'the disk is full' }, ['closing fell back: the disk is full']],
    [
      { settled: [{ move: MOVE, isUnread: true, problem: 'cannot be read' }] },
      ['closing fell back: ticket 900 cannot be read'],
    ],
    [{ settled: [{ move: MOVE, problem: 'has nobody' }] }, []],
    [{}, []],
  ])('names before a label score the part that may have fallen back, with %o', (seen, expected) => {
    // ARRANGE
    const entries = [earnedAt(day(5), BARS.score)];
    const facts = partFactsOf({ bar: BARS.score, seen, facts: { entries, beforeScore: 'labels' } });
    // ACT
    const actual = unsureParts(facts);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('says that a part stays held when other tickets stop each run from reading on', () => {
    // ARRANGE
    const left = { leftOver: 2, stoppedBy: 1 };
    const facts = partFactsOf({
      bar: ROW,
      seen: { unread: UNREAD },
      facts: { entries: [earnedAt(day(5), ROW)], ...left },
    });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual.why).toEqual([
      '2 changed tickets are still to be read, and this run had no call left for one: 1 ticket is not among the newest 3,000, where the list of GitHub ends, so it costs a call in every run. The part stays held as long as that is so',
    ]);
  });

  const byScore = { from: day(3), score: { at: day(3), progress: 'all' } };

  it.each([
    [[earnedAt(day(5), BARS.kept)], day(5)],
    [[earnedAt(day(5), BARS.kept, { proof: byScore })], day(3)],
    [[earnedAt(day(5), BARS.kept, { proof: { ...byScore, tickets: ['1'] } })], day(5)],
    [[], SINCE],
  ])('says from when on it counts what was overruled, with the ledger %o', (entries, from) => {
    // ARRANGE
    const kept = partFactsOf({ bar: BARS.kept, facts: { entries } });
    const row = partFactsOf({ bar: ROW, facts: { entries } });
    // ACT
    const actual = [kept, row].map((facts) => standingOf('closing', facts));
    // ASSERT
    expect(actual[0]).toHaveProperty('countedFrom', from);
    expect(actual[1]).not.toHaveProperty('countedFrom');
  });

  it('ends for two parts that come after each other', () => {
    // ARRANGE
    const part = { step: 2 as const, since: SINCE, bar: BARS.score };
    const facts = partFactsOf({
      ...{ bar: BARS.score, part: { after: ['ready'] } },
      parts: { ready: { ...part, transitions: ['ready-for-agent'], after: ['closing'] } },
      facts: { entries: ['closing', 'ready'].map((name) => earnedAt(day(5), BARS.score, { part: name })) },
    });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual.now).toBe(2);
  });

  it('names a file that cannot be read also for a part on step 1, and only when its bar is that score', () => {
    // ARRANGE
    const facts = { problems: { labels: ['a label score cannot be read'] } };
    const seeds = [BARS.score, ROW].map((bar) => partFactsOf({ bar, part: { step: 1, since: undefined }, facts }));
    // ACT
    const actual = seeds.map((seed) => standingOf('closing', seed).why);
    // ASSERT
    expect(actual).toEqual([['a label score cannot be read'], []]);
  });

  it('says for a part on step 1 that the row which met its bar was broken since', () => {
    // ARRANGE
    const row = { tickets: ['1'] };
    const facts = partFactsOf({
      ...{ bar: ROW, part: { step: 1, since: undefined }, seen: { row } },
      facts: { entries: [earnedAt(day(5), ROW)] },
    });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual.why).toEqual([`the row that met its bar on ${day(5)} was broken since, so do not switch it on now`]);
  });

  it.each([
    ['is not known beyond the newest tickets', { tickets: ['1'], isCutOff: true as const }],
    ['cannot be read', { tickets: [], unread: 'ticket 7 cannot be read' }],
    ['is still full', { tickets: ['1', '2', '3'] }],
  ])('says nothing for a part on step 1 whose row %s', (_name, row) => {
    // ARRANGE
    const facts = partFactsOf({
      ...{ bar: ROW, part: { step: 1, since: undefined }, seen: { row } },
      facts: { entries: [earnedAt(day(5), ROW)] },
    });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual.why).toEqual([]);
  });

  it('shows how many were overruled, and nothing when a ticket cannot be read', () => {
    // ARRANGE
    const verdicts = [verdict(1, 'overruled')];
    const seeds = [{ verdicts }, { verdicts, unread: 'ticket 7 cannot be read' }];
    // ACT
    const actual = seeds.map((seen) => standingOf('closing', partFactsOf({ bar: BARS.kept, seen })).overruled);
    // ASSERT
    expect(actual).toEqual([[{ overruled: 1, of: 1, allowed: 1 }], []]);
  });

  it('takes no other score for a label score', () => {
    // ARRANGE
    const checks = scoreAt(day(4), { score: 'checks' });
    // ACT
    const actual = judged(partFactsOf({ bar: BARS.score, facts: { measured: [checks] } }));
    // ASSERT
    expect(actual.why).toEqual(["no label score of this version on today's set is measured"]);
  });

  it.each([
    [undefined, { confirmed: 'unknown' }],
    [{ tickets: [], unread: 'ticket 7 cannot be read' }, { confirmed: 'unknown' }],
    [{ tickets: ['1', '2'] }, { confirmed: 2 }],
    [
      { tickets: ['1'], isCutOff: true as const },
      { confirmed: 1, confirmedNote: 'not known beyond the newest 100' },
    ],
  ])('shows the row %o as %o', (row, shown) => {
    // ARRANGE
    const facts = partFactsOf({ bar: ROW, seen: row === undefined ? {} : { row } });
    // ACT
    const actual = standingOf('closing', facts);
    // ASSERT
    expect(actual).toMatchObject(shown);
  });

  it('gives a config with the steps that count now, and the parts that are lower than configured', () => {
    // ARRANGE
    const facts = partFactsOf({ bar: ROW, facts: { entries: [earnedAt(day(5), ROW), fallenAt(day(6))] } });
    const standings = standingsOf(facts);
    // ACT
    const actual = [withStepsNow(facts.config, standings).parts.closing?.step, fallenBack(standings)];
    // ASSERT
    expect(actual).toEqual([1, [expect.stringContaining('closing behaves as on step 1, because it fell back')]]);
  });

  it('counts a part that no standing knows as step 1', () => {
    // ARRANGE
    const config = { parts: { closing: { transitions: ['done'], step: 2 } } } as unknown as TriageConfig;
    // ACT
    const actual = withStepsNow(config, {});
    // ASSERT
    expect(actual.parts.closing?.step).toBe(1);
  });
});
