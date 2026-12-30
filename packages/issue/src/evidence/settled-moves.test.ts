import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { ticketReaders } from '../ticket/ticket-reader.impure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { reversedMove } from './held-parts.pure.ts';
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
    eventsWithChanges: (id: string) => read(`events ${id}`),
  } as unknown as Tracker;
  return {
    calls,
    tracker,
    asked: { config, reader: ticketReaders(tracker)(), records: { decisions: [], intents: [], unreadable: [] } },
  };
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
  it('holds a part when nobody can tell who made an act after its move', async () => {
    // ARRANGE
    const { asked, tracker } = askedOf();
    const at = Date.parse(SINCE) + 5000;
    const reopened = { kind: 'closed' as const, reason: 'not planned', at, actor: 'maintainer' };
    const later = { ...move('two'), to: 'gone', made: 'unknown' as const, at: '2026-12-30T10:00:04Z' };
    const reader = ticketReaders({ ...tracker, eventsWithChanges: async () => [reopened] })();
    const states = { ...config.states, gone: { meaning: 'gone', closes: 'not planned' as const, moves: {} } };
    const records = {
      intents: [],
      unreadable: [],
      decisions: [move('one'), later].map((each) => ({
        id: each.id,
        ticket: '12',
        written: { labels: [], move: each },
      })),
    } as unknown as typeof asked.records;
    // ACT
    const actual = await settledMoves({ config: { ...config, states }, reader, records }, [move('one')]);
    // ASSERT
    expect(actual).toMatchObject([{ problem: expect.stringContaining('nobody can tell') as string }]);
  });

  it('holds a part for a reversal of a move that landed since the switch, and not before it', () => {
    // ARRANGE
    const reversal = { at: Date.parse(SINCE) + 5000, what: 'was reopened' };
    const landed = [Date.parse(SINCE), Date.parse(SINCE) - 1000];
    // ACT
    const actual = landed.map((time) =>
      reversedMove(config, 'closing', [{ move: move('one'), landed: time, reversal }]),
    );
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
