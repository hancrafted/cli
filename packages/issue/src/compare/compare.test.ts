import { describe, expect, it } from 'vitest';
import type { AgentRun, ScoreResult } from '../score/score.types.ts';
import { compareResults, isIncomplete } from './compare.pure.ts';

const run = (priority: readonly string[], reason = 'r'): AgentRun => ({
  kind: 'proposed',
  proposal: { fields: { priority: priority.map((value) => ({ value, reason, quote: 'q' })) } },
});

const failed: AgentRun = { kind: 'run-failed', problems: ['no quota'] };

type Runs = Readonly<Record<string, AgentRun>>;

const result = (runs: Runs, changes: Partial<ScoreResult> = {}): ScoreResult => ({
  at: '2026-12-30T10:00:00.000Z',
  hancrafted: '1.0.0',
  hashes: { set: 's', config: 'c', skill: 'k', message: 'm' },
  agent: 'copilot',
  standIn: false,
  model: 'm',
  effort: 'high',
  codeAt: 'abc',
  source: '/shop/tickets.json',
  rules: {},
  columns: [
    { field: 'priority', values: ['P1', 'P2', 'P3'] },
    { field: 'team', values: ['vans'] },
  ],
  ticketHashes: Object.fromEntries(Object.keys(runs).map((id) => [id, `text of ${id}`])),
  selected: Object.keys(runs),
  notSelected: [],
  complete: true,
  results: Object.fromEntries(Object.entries(runs).map(([id, agent]) => [id, { agent }])),
  ...changes,
});

const compared = (first: ScoreResult, second: ScoreResult) => {
  const made = compareResults(first, second);
  if (made.kind === 'refused') throw new Error(made.problem);
  return made.comparison;
};

const SAME = {
  config: 'same',
  reading: 'same',
  skill: 'same',
  message: 'same',
  model: 'same',
  effort: 'same',
  agent: 'same',
  standIn: 'same',
  set: 'same',
  code: 'same',
  hancrafted: 'same',
};

const HASHES = { set: 's', config: 'c', skill: 'k', message: 'm' };

const CHANGED = [{ a: run(['P3']) }, { a: run(['P1']) }] as const;

describe('success cases', () => {
  it('names each changed field with both values and both reasons', () => {
    // ARRANGE
    const expected = [
      { id: 'a', field: 'priority', from: ['P3'], to: ['P1'], fromReason: 'calm', toReason: 'warm', text: 'same' },
    ];
    // ACT
    const { changed, unchanged } = compared(
      result({ a: run(['P3'], 'calm'), b: run(['P2']) }),
      result({ a: run(['P1'], 'warm'), b: run(['P2'], 'other words') }),
    );
    // ASSERT
    expect([changed, unchanged]).toEqual([expected, 1]);
  });

  it.each([
    ['config', { hashes: { ...HASHES, config: 'd' } }],
    ['reading', { hashes: { ...HASHES, reading: 'r' } }],
    ['skill', { hashes: { ...HASHES, skill: 'l' } }],
    ['message', { hashes: { ...HASHES, message: 'n' } }],
    ['set', { hashes: { ...HASHES, set: 't' } }],
    ['standIn', { standIn: true }],
    ['model', { model: 'n' }],
    ['effort', { effort: 'low' }],
    ['agent', { agent: 'claude' as const }],
    ['code', { codeAt: 'def' }],
    ['hancrafted', { hancrafted: '1.0.1' }],
  ])('says that the %s differs', (basis, changes) => {
    // ARRANGE
    const runs = { a: run(['P1']) };
    // ACT
    const { basis: actual } = compared(result(runs), result(runs, changes));
    // ASSERT
    expect(actual).toEqual({ ...SAME, [basis]: 'differs' });
  });

  it('names the rules that were added and removed', () => {
    // ARRANGE
    const first = result({}, { rules: { priority: ['old', 'kept'] } });
    const second = result({}, { rules: { priority: ['kept', 'new'], team: ['one'] } });
    // ACT
    const { rules } = compared(first, second);
    // ASSERT
    expect(rules).toEqual([
      { field: 'priority', added: ['new'], removed: ['old'], moved: [] },
      { field: 'team', added: ['one'], removed: [], moved: [] },
    ]);
  });

  it('names a rule that moved with both places, and one that was doubled as added', () => {
    // ARRANGE
    const first = result({}, { rules: { priority: ['one', 'two', 'three'] } });
    const second = result({}, { rules: { priority: ['two', 'one', 'three', 'three'] } });
    const moved = [
      { rule: 'two', from: 2, to: 1 },
      { rule: 'one', from: 1, to: 2 },
    ];
    // ACT
    const { rules } = compared(first, second);
    // ASSERT
    expect(rules).toEqual([{ field: 'priority', added: ['three'], removed: [], moved }]);
  });

  it('counts a changed decision as variation when nothing that the agent read or ran differs', () => {
    // ARRANGE
    const [before, after] = CHANGED;
    // ACT
    const { variation } = compared(result(before), result(after, { hashes: { ...HASHES, set: 't' } }));
    // ASSERT
    expect(variation).toBe(1);
  });

  it('names the tickets that appeared, disappeared or failed, each with its values and the problem', () => {
    // ARRANGE
    const first = result({ gone: run(['P1']), one: failed, two: run(['P1']), both: failed });
    const second = result({ one: run(['P1']), two: failed, both: failed, fresh: run(['P1']) });
    const values = { values: { priority: ['P1'] } };
    const problem = { problem: 'no quota' };
    // ACT
    const actual = compared(first, second);
    // ASSERT
    expect(actual).toMatchObject({
      appeared: [{ id: 'fresh', before: { absent: 'not in the first result' }, after: values }],
      disappeared: [{ id: 'gone', before: values, after: { absent: 'not in the second result' } }],
      failedInFirst: [{ id: 'one', before: problem, after: values }],
      failedInSecond: [{ id: 'two', before: values, after: problem }],
      failedInBoth: [{ id: 'both', before: problem, after: problem }],
      changed: [],
    });
  });

  it('gives the reason of a list for a ticket that it left out', () => {
    // ARRANGE
    const second = result({}, { leftOut: [{ id: 'a', reason: 'ticket a is closed' }] });
    // ACT
    const { disappeared } = compared(result({ a: run(['P1']) }), second);
    // ASSERT
    expect(disappeared[0]?.after).toEqual({ absent: 'ticket a is closed' });
  });

  it('names a ticket that no result triaged, because one of them left it out', () => {
    // ARRANGE
    const first = result({ a: run(['P1']) }, { leftOut: [{ id: 'old', reason: 'ticket old is closed' }] });
    const second = result({ a: run(['P1']) }, { leftOut: [{ id: 'new', reason: 'ticket new is closed' }] });
    const expected = [
      { id: 'old', before: { absent: 'ticket old is closed' }, after: { absent: 'not in the second result' } },
      { id: 'new', before: { absent: 'not in the first result' }, after: { absent: 'ticket new is closed' } },
    ];
    // ACT
    const { leftOut } = compared(first, second);
    // ASSERT
    expect(leftOut).toEqual(expected);
  });

  it('puts the lost value of the first column first, among the tickets and within one', () => {
    // ARRANGE
    const both = (priority: string): AgentRun => {
      const choice = (value: string) => [{ value, reason: 'r', quote: 'q' }];
      return { kind: 'proposed', proposal: { fields: { team: choice('vans'), priority: choice(priority) } } };
    };
    const first = result({ a: both('P3'), b: both('P2'), c: both('P1') });
    // ACT
    const { failedInSecond } = compared(first, result({ a: failed, b: failed, c: failed }));
    // ASSERT
    expect(failedInSecond.map(({ id }) => id)).toEqual(['c', 'b', 'a']);
    expect(JSON.stringify(failedInSecond[0]?.before)).toBe('{"values":{"priority":["P1"],"team":["vans"]}}');
  });
});

describe('failure cases', () => {
  it('refuses two results of different ticket files', () => {
    // ARRANGE
    const expected = {
      kind: 'refused',
      problem: 'the results are of different ticket files: /shop/tickets.json and /other/tickets.json',
    };
    // ACT
    const actual = compareResults(result({}), result({}, { source: '/other/tickets.json' }));
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('refuses results of different sets when one does not name its file', () => {
    // ARRANGE
    const first = result({}, { source: undefined });
    // ACT
    const actual = compareResults(first, result({}, { hashes: { set: 't', config: 'c', skill: 'k', message: 'm' } }));
    // ASSERT
    expect(actual.kind).toBe('refused');
  });
});

describe('edge cases', () => {
  it('names a ticket whose text differs, and never counts its change as variation', () => {
    // ARRANGE
    const [before, after] = CHANGED;
    const second = result(after, { ticketHashes: { a: 'another text' } });
    // ACT
    const actual = compared(result(before), second);
    // ASSERT
    expect(actual).toMatchObject({ otherText: ['a'], variation: 0, changed: [{ id: 'a', text: 'differs' }] });
  });

  it.each(['__proto__', 'constructor'])('compares a ticket with the name %s like any other', (id) => {
    // ARRANGE
    const runs = (priority: string) => Object.fromEntries([[id, run([priority])]]);
    const untold = result(runs('P1'), { ticketHashes: {} });
    // ACT
    const [told, unknown] = [result(runs('P1')), untold].map((second) => compared(result(runs('P3')), second));
    // ASSERT
    expect(told?.changed).toMatchObject([{ id, from: ['P3'], to: ['P1'], text: 'same' }]);
    expect([told?.variation, unknown?.changed[0]?.text]).toEqual([1, 'unknown']);
  });

  it.each([
    ['a result does not store what the agent read', { ticketHashes: undefined }],
    ['the message differs', { hashes: { ...HASHES, message: 'n' } }],
    ['the agent was a stand-in in one run', { standIn: true }],
    ['only one run names its effort', { effort: null }],
  ])('counts nothing as variation when %s', (_name, changes) => {
    // ARRANGE
    const [before, after] = CHANGED;
    // ACT
    const { variation } = compared(result(before), result(after, changes));
    // ASSERT
    expect(variation).toBe(0);
  });

  it.each([
    ['model', { model: 'default' }],
    ['effort', { effort: null }],
  ] as const)(
    'does not know whether two runs that name no %s had the same, so nothing is variation',
    (name, unnamed) => {
      // ARRANGE
      const [before, after] = CHANGED;
      // ACT
      const { basis, variation } = compared(result(before, unnamed), result(after, unnamed));
      // ASSERT
      expect([basis, variation]).toEqual([{ ...SAME, [name]: 'unknown' }, 0]);
    },
  );

  it('calls no change the variation of an agent when a stand-in answered in both runs', () => {
    // ARRANGE
    const [before, after] = CHANGED;
    const standIn = true;
    // ACT
    const { basis, variation, coverage } = compared(result(before, { standIn }), result(after, { standIn }));
    // ASSERT
    expect([basis, variation]).toEqual([SAME, 0]);
    expect([coverage.first.standIn, coverage.second.standIn]).toEqual([true, true]);
  });

  it('says for each result what it did not run, and names the tickets that are in neither', () => {
    // ARRANGE
    const first = result({ a: run(['P1']) }, { notSelected: ['b', 'c'] });
    const second = result({ b: failed }, { selected: ['b', 'd'], notSelected: ['a', 'c'] });
    const absent = 'not run, because --only left it out';
    // ACT
    const actual = compared(first, second);
    // ASSERT
    expect(actual).toMatchObject({
      coverage: {
        first: { notSelected: ['b', 'c'], withoutAnswer: [] },
        second: { notSelected: ['a', 'c'], withoutAnswer: ['b', 'd'] },
      },
      inNeither: ['c'],
      disappeared: [{ id: 'a', after: { absent } }],
      appeared: [{ id: 'b', before: { absent } }, { id: 'd' }],
    });
  });

  it.each([
    ['both are whole', [{}, {}], false],
    ['the first is partial', [{ notSelected: ['z'] }, {}], true],
    ['the second is partial', [{}, { notSelected: ['z'] }], true],
    ['the second does not store whether it is partial', [{}, { notSelected: undefined }], true],
    ['the second did not run a ticket', [{}, { selected: ['a', 'b'] }], true],
  ] as const)('knows whether something is missing when %s', (_name, [inFirst, inSecond], expected) => {
    // ARRANGE
    const runs = { a: run(['P1']) };
    // ACT
    const actual = isIncomplete(compared(result(runs, inFirst), result(runs, inSecond)));
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('takes the same values in another order for no change', () => {
    // ARRANGE
    const first = result({ a: run(['x', 'y']) });
    // ACT
    const { changed } = compared(first, result({ a: run(['y', 'x']) }));
    // ASSERT
    expect(changed).toEqual([]);
  });

  it('counts a ticket that was selected and never ran as failed', () => {
    // ARRANGE
    const second = result({}, { selected: ['a'] });
    // ACT
    const actual = compared(result({ a: run(['P1']) }), second);
    // ASSERT
    expect(actual.failedInSecond).toMatchObject([{ id: 'a', after: { problem: 'not run' } }]);
  });

  it('says that the rules are not stored when a result holds none', () => {
    // ARRANGE
    const first = result({}, { rules: undefined });
    // ACT
    const { rules } = compared(first, result({}));
    // ASSERT
    expect(rules).toBe('not stored');
  });
});
