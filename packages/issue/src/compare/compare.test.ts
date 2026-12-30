import { describe, expect, it } from 'vitest';
import type { AgentRun, ScoreResult } from '../score/score.types.ts';
import { compareResults } from './compare.pure.ts';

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
  effort: null,
  codeAt: 'abc',
  source: '/shop/tickets.json',
  rules: {},
  selected: Object.keys(runs),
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
  config: false,
  skill: false,
  model: false,
  effort: false,
  agent: false,
  set: false,
  code: false,
  hancrafted: false,
};

describe('success cases', () => {
  it('names each changed field with both values and both reasons', () => {
    // ARRANGE
    const expected = [{ id: 'a', field: 'priority', from: ['P3'], to: ['P1'], fromReason: 'calm', toReason: 'warm' }];
    // ACT
    const { changed, unchanged } = compared(
      result({ a: run(['P3'], 'calm'), b: run(['P2']) }),
      result({ a: run(['P1'], 'warm'), b: run(['P2'], 'other words') }),
    );
    // ASSERT
    expect([changed, unchanged]).toEqual([expected, 1]);
  });

  it.each([
    ['config', { hashes: { set: 's', config: 'd', skill: 'k', message: 'n' } }],
    ['skill', { hashes: { set: 's', config: 'c', skill: 'l', message: 'n' } }],
    ['set', { hashes: { set: 't', config: 'c', skill: 'k', message: 'm' } }],
    ['model', { model: 'n' }],
    ['effort', { effort: 'high' }],
    ['agent', { agent: 'claude' as const }],
    ['code', { codeAt: 'def' }],
    ['hancrafted', { hancrafted: '1.0.1' }],
  ])('says that the %s differs', (basis, changes) => {
    // ARRANGE
    const runs = { a: run(['P1']) };
    // ACT
    const { differs } = compared(result(runs), result(runs, changes));
    // ASSERT
    expect(differs).toEqual({ ...SAME, [basis]: true });
  });

  it('names the rules that were added and removed', () => {
    // ARRANGE
    const first = result({}, { rules: { priority: ['old', 'kept'] } });
    const second = result({}, { rules: { priority: ['kept', 'new'], team: ['one'] } });
    // ACT
    const { rules } = compared(first, second);
    // ASSERT
    expect(rules).toEqual([
      { field: 'priority', added: ['new'], removed: ['old'] },
      { field: 'team', added: ['one'], removed: [] },
    ]);
  });

  it('names the tickets that appeared, disappeared or failed', () => {
    // ARRANGE
    const first = result({ gone: run(['P1']), one: failed, two: run(['P1']), both: failed });
    const second = result({ one: run(['P1']), two: failed, both: failed, fresh: run(['P1']) });
    // ACT
    const actual = compared(first, second);
    // ASSERT
    expect(actual).toMatchObject({
      appeared: ['fresh'],
      disappeared: ['gone'],
      failedInFirst: ['one'],
      failedInSecond: ['two'],
      failedInBoth: ['both'],
      changed: [],
    });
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
    expect(actual.failedInSecond).toEqual(['a']);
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
