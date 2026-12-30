import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Records } from '../record/decision.types.ts';
import { ticketReader } from '../ticket/ticket-reader.impure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { doubtfulMove, movesThatCount, reversedMove } from './held-parts.pure.ts';
import type { OwnMove } from './move.types.ts';
import { settledMoves } from './settled-moves.impure.ts';

const SINCE = '2026-12-30T10:00:00Z';

const NOTHING = { read: () => undefined, save: () => undefined };

const KEPT = { events: NOTHING, skillActs: NOTHING };

const config = {
  ...evidenceDocument(configDocument()),
  parts: { closing: { transitions: ['done'], step: 2, since: SINCE } },
} as unknown as TriageConfig;

const move = (id: string): OwnMove => ({
  ...{ id, ticket: '12', to: 'done', guard: 'solved', at: SINCE, by: 'maintainer', made: true, landedAt: SINCE },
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
    asked: {
      config,
      reader: ticketReader({ tracker, kept: KEPT }),
      records: { decisions: [], intents: [], unreadable: [] },
    },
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
    const reader = ticketReader({ tracker: { ...tracker, eventsWithChanges: async () => [reopened] }, kept: KEPT });
    const states = { ...config.states, gone: { meaning: 'gone', closeAs: 'not planned' as const, transitions: [] } };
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

  it('holds a part for a reversal of a move that landed since its bar was met, and not before it', () => {
    // ARRANGE
    const reversal = { at: Date.parse(SINCE) + 5000, what: 'was reopened' };
    const landed = [Date.parse(SINCE), Date.parse(SINCE) - 1000];
    // ACT
    const actual = landed.map((time) => reversedMove([{ move: move('one'), landed: time, reversal }], SINCE));
    // ASSERT
    expect(actual).toEqual([expect.stringContaining('was reopened'), undefined]);
  });

  it('is freed by a new since from a move of unknown maker, and not from a ticket that it cannot read', () => {
    // ARRANGE
    const [before, same] = [Date.parse(SINCE) - 1000, Date.parse(SINCE)];
    const settled = [
      { move: move('one'), landed: before, problem: 'nobody can tell' },
      { move: move('one'), landed: same, problem: 'nobody can tell' },
      { move: move('one'), isUnread: true as const, problem: 'cannot be read' },
    ];
    // ACT
    const actual = settled.map((each) => doubtfulMove([each], SINCE));
    // ASSERT
    expect(actual).toEqual([
      undefined,
      expect.stringContaining('nobody can tell'),
      expect.stringContaining('cannot be read'),
    ]);
  });
});

describe('edge cases', () => {
  it('looks only at moves that can have landed in the second in which the bar was met, or later', () => {
    // ARRANGE
    const times = ['2026-12-30T09:59:59Z', '2026-12-30T10:00:00Z', '2026-12-30T10:00:01Z'];
    const decisions = times.map((time) => ({
      ...{ id: time, ticket: '12' },
      written: { labels: [], move: { ...move(time), at: time, landedAt: time } },
    }));
    const records = { decisions, intents: [], unreadable: [] } as unknown as Records;
    // ACT
    const actual = movesThatCount({ config, records }, 'closing', '2026-12-30T10:00:00.900Z');
    // ASSERT
    expect(actual.map(({ id }) => id)).toEqual(times.slice(1));
  });

  it('asks GitHub nothing when triage moved no ticket', async () => {
    // ARRANGE
    const { asked, calls } = askedOf();
    // ACT
    await settledMoves(asked, []);
    // ASSERT
    expect(calls).toEqual([]);
  });
});
