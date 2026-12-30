import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { heldReason } from './held-parts.pure.ts';
import type { OwnMove } from './move.types.ts';
import { settledMoves } from './settled-moves.impure.ts';

const SINCE = '2026-12-30T10:00:00Z';

const config = {
  ...evidenceDocument(configDocument()),
  parts: { closing: { moves: ['done'], step: 2, since: SINCE } },
} as unknown as TriageConfig;

const move = (id: string): OwnMove => ({
  ...{ id, ticket: '12', to: 'done', when: 'solved', at: SINCE, by: 'maintainer', made: true, landedAt: SINCE },
});

function askedOf() {
  const calls: string[] = [];
  const read = (call: string) => {
    calls.push(call);
    return Promise.resolve([]);
  };
  const tracker = {
    states: async () => (await read('states'), [waitingTicket()]),
    events: (id: string) => read(`events ${id}`),
  } as unknown as Tracker;
  return { calls, asked: { config, tracker, records: { decisions: [], intents: [], unreadable: [] } } };
}

describe('success cases', () => {
  it('reads the events of a ticket once, also with two own moves on it', async () => {
    // ARRANGE
    const { asked, calls } = askedOf();
    // ACT
    await settledMoves(asked, [move('one'), move('two')]);
    // ASSERT
    expect(calls).toEqual(['states', 'events 12']);
  });
});

describe('failure cases', () => {
  it('holds a part for a reversal of a move that landed since the switch, and not before it', () => {
    // ARRANGE
    const reversal = { at: Date.parse(SINCE) + 5000, what: 'was reopened' };
    const landed = [Date.parse(SINCE), Date.parse(SINCE) - 1000];
    // ACT
    const actual = landed.map((time) => heldReason(config, 'closing', [{ move: move('one'), landed: time, reversal }]));
    // ASSERT
    expect(actual).toEqual([expect.stringContaining('was reopened'), undefined]);
  });
});

describe('edge cases', () => {
  it('asks GitHub nothing when triage moved no ticket', async () => {
    // ARRANGE
    const { asked, calls } = askedOf();
    // ACT
    await settledMoves(asked, []);
    // ASSERT
    expect(calls).toEqual([]);
  });
});
