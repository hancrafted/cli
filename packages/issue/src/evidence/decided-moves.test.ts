import { describe, expect, it } from 'vitest';
import type { Decision, Intent, Records } from '../record/decision.types.ts';
import { decidedMoves } from './decided-moves.pure.ts';

const VERSION = { agent: 'copilot', model: null, effort: null, skillHash: 'skill' };

const DECISION = {
  ...{ id: 'one', time: '2026-12-30T10:05:00Z', ticket: '12', milliseconds: 60_000, kind: 'failed' },
  ...{ ...VERSION, configHash: 'config', steps: {}, proposal: {}, finding: { state: 'done' }, written: { labels: [] } },
} as unknown as Decision;

const noteOf = (id: string, changes: Partial<NonNullable<Intent['move']>> = {}, ticket = '12'): Intent => ({
  ...{ id, time: '2026-12-30T10:00:00Z', ticket, labels: [] },
  move: { to: 'done', guard: 'solved', at: '2026-12-30T10:02:00Z', version: VERSION, ...changes },
});

const recordsOf = (decisions: readonly Decision[], intents: readonly Intent[]): Records => ({
  ...{ decisions, intents, unreadable: [] },
});

describe('success cases', () => {
  it('judges a decision without a move from the start of its run', () => {
    // ARRANGE
    const records = recordsOf([DECISION], []);
    // ACT
    const actual = decidedMoves(records, '12');
    // ASSERT
    expect(actual).toMatchObject([{ id: 'one', to: 'done', from: Date.parse('2026-12-30T10:04:00Z') }]);
  });

  it('judges a decision whose move was only noted from the time of the note', () => {
    // ARRANGE
    const records = recordsOf([DECISION], [noteOf('one')]);
    // ACT
    const actual = decidedMoves(records, '12');
    // ASSERT
    expect(actual).toMatchObject([{ id: 'one', from: Date.parse('2026-12-30T10:02:00Z') }]);
  });
});

describe('failure cases', () => {
  it('gives no move of another ticket', () => {
    // ARRANGE
    const records = recordsOf([], [noteOf('one'), noteOf('two', {}, '13')]);
    // ACT
    const actual = decidedMoves(records, '12');
    // ASSERT
    expect(actual.map(({ id }) => id)).toEqual(['one']);
  });
});

describe('edge cases', () => {
  it('calls a move of a dead run unknown only when the run had begun to send it', () => {
    // ARRANGE
    const records = recordsOf([], [noteOf('one'), noteOf('two', { begun: true })]);
    // ACT
    const actual = decidedMoves(records, '12');
    // ASSERT
    expect(actual.map(({ move }) => move?.made)).toEqual([undefined, 'unknown']);
  });
});
