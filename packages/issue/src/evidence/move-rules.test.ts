import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Decision, Records } from '../record/decision.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { ticketsToLookAt } from './every-fifth.pure.ts';
import { landingOf, standsWhereLeft } from './landing.pure.ts';
import { endOfMove } from './move-end.pure.ts';
import type { MoveMade } from './move.types.ts';
import { closedByTriage, ownMoves } from './own-moves.pure.ts';
import { reversalOf } from './reversal.pure.ts';

const SINCE = '2026-12-30T00:00:00Z';

const AT = '2026-12-30T10:00:00Z';

const minutes = (count: number): number => Date.parse(AT) + count * 60_000;

const time = (count: number): string => new Date(minutes(count)).toISOString();

const document = evidenceDocument(configDocument());

const config = {
  ...document,
  parts: { ...document.parts, ready: { moves: ['ready-for-agent'], step: 2, since: SINCE } },
} as unknown as TriageConfig;

const CLOSING: MoveMade = { to: 'done', when: 'solved', at: AT, seenAt: AT, made: true, landedAt: AT };

const READY: MoveMade = { ...CLOSING, to: 'ready-for-agent', when: 'ready' };

const recordsOf = (moves: readonly (readonly [string, MoveMade])[]): Records => ({
  decisions: moves.map(([ticket, move], index) => {
    const written = { labels: [], move };
    return { id: `id-${index}`, ticket, written } as unknown as Decision;
  }),
  intents: [],
  unreadable: [],
});

const closed = (changes: Partial<Ticket> = {}): Ticket => ({
  ...waitingTicket(),
  ...{ open: false, closedAs: 'completed', closedAt: minutes(0), ownComments: { count: 1, author: 'maintainer' } },
  ...changes,
});

const event = (kind: TicketEvent['kind'], at: number, more: Partial<TicketEvent> = {}): TicketEvent => ({
  kind,
  at: minutes(at),
  actor: 'maintainer',
  ...more,
});

describe('success cases', () => {
  it('marks the fifth ticket by the time of its move, and counts a ticket once', () => {
    // ARRANGE
    const order = ['25', '21', '22', '21', '23', '24', '26'];
    const moves = order.map((ticket, index) => [ticket, { ...READY, landedAt: time(index) }] as const);
    // ACT
    const actual = ticketsToLookAt(config, recordsOf(moves.toReversed()), []);
    // ASSERT
    expect([...actual]).toEqual(['24']);
  });

  it('orders its own moves by the time of GitHub, with the ones of runs without an end', () => {
    // ARRANGE
    const { to, when, at } = CLOSING;
    const records = recordsOf([
      ['12', { ...CLOSING, at: time(9), landedAt: time(2) }],
      ['13', { ...CLOSING, landedAt: time(1) }],
    ]);
    const intents = [{ id: 'open', time: at, ticket: '14', labels: [], move: { to, when, at } }];
    // ACT
    const actual = ownMoves({ ...records, intents });
    // ASSERT
    expect(actual.map(({ ticket, made }) => [ticket, made])).toEqual([
      ['14', 'unknown'],
      ['13', true],
      ['12', true],
    ]);
  });

  it.each(['solved', 'gone'] as const)('remembers that it closed a ticket as %s', (when) => {
    // ARRANGE
    const records = recordsOf([['12', { ...CLOSING, when }]]);
    // ACT
    const actual = [closedByTriage(records, '12'), closedByTriage(records, '13')];
    // ASSERT
    expect(actual).toEqual([true, false]);
  });

  it('knows its own closing by an App from both ways to write the login', () => {
    // ARRANGE
    const ticket = closed({ ownComments: { count: 1, author: 'app/Triage' } });
    const events = [event('closed', 0, { actor: 'triage[bot]', reason: 'completed' })];
    // ACT
    const actual = endOfMove({ config, move: CLOSING, ticket, events });
    // ASSERT
    expect(actual).toEqual({ kind: 'whole', landed: minutes(0) });
  });
});

describe('failure cases', () => {
  it.each([
    ['made by half', { ...READY, made: 'half' as const, landedAt: undefined }, minutes(0)],
    ['of unknown end that did not land', { ...READY, made: 'unknown' as const, landedAt: undefined }, undefined],
    ['from before since', { ...READY, landedAt: '2026-12-29T10:00:00Z' }, undefined],
  ])('counts no move %s among the tickets that it made ready', (_name, move, landed) => {
    // ARRANGE
    const moves = ['21', '22', '23', '24', '25'].map((ticket) => [ticket, READY] as const);
    const records = recordsOf([['20', move], ...moves]);
    // ACT
    const actual = ticketsToLookAt(config, records, [{ move: { ...move, id: 'id-0', ticket: '20' }, landed }]);
    // ASSERT
    expect([...actual]).toEqual(['25']);
  });

  it('takes back nothing by an event from before the move', () => {
    // ARRANGE
    const events = [event('reopened', -1), event('closed', 0)];
    // ACT
    const actual = reversalOf({ config, move: CLOSING, ticket: closed(), events });
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('counts a closed ticket that is open again as taken back, also when no event says so', () => {
    // ARRANGE
    const ticket = { ...waitingTicket(), open: true };
    // ACT
    const actual = [CLOSING, { ...CLOSING, made: 'unknown' as const }].map((move) =>
      reversalOf({ config, move, ticket, events: [] }),
    );
    // ASSERT
    expect(actual).toEqual([{ at: minutes(0), what: 'is open again' }, undefined]);
  });

  it('does not take a closing from before the attempt for its own', () => {
    // ARRANGE
    const events = [event('closed', -1, { reason: 'completed' })];
    // ACT
    const actual = endOfMove({ config, move: CLOSING, ticket: closed(), events });
    // ASSERT
    expect(actual).toEqual({ kind: 'unclear' });
  });
});

describe('edge cases', () => {
  it.each([
    [1, minutes(1)],
    [10, minutes(10)],
    [11, undefined],
  ])('an attempt of unknown end that shows after %i minutes landed at %s', (after, expected) => {
    // ARRANGE
    const move: MoveMade = { ...CLOSING, made: 'unknown', landedAt: undefined };
    // ACT
    const actual = landingOf({ config, move, events: [event('closed', after)] });
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['one second later, as GitHub sometimes says', 1 / 60, true],
    ['a minute later, so somebody closed it again', 1, false],
  ])('looks whether an own closing stands when the ticket was closed %s', (_name, after, expected) => {
    // ARRANGE
    const ticket = closed({ closedAt: minutes(after) });
    // ACT
    const actual = standsWhereLeft({ config, move: CLOSING, ticket });
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('reads more about a ready ticket that was closed as not planned and kept its label', () => {
    // ARRANGE
    const labels = ['ready-for-agent'];
    const tickets = [closed({ labels }), closed({ labels, closedAs: 'not planned' })];
    // ACT
    const actual = tickets.map((ticket) => standsWhereLeft({ config, move: READY, ticket }));
    // ASSERT
    expect(actual).toEqual([true, false]);
  });
});
