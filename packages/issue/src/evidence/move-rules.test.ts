import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Decision, Records } from '../record/decision.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { ticketsToLookAt } from './every-fifth.pure.ts';
import { standsAsLeft } from './landing.pure.ts';
import { endOfMove } from './move-end.pure.ts';
import type { MoveMade, OwnMove } from './move.types.ts';
import { closedByTriage, ownMoves } from './own-moves.pure.ts';
import { landingOf, reversalOf } from './reversal.pure.ts';
import { ticketActs } from './ticket-acts.pure.ts';

const SINCE = '2026-12-30T00:00:00Z';

const AT = '2026-12-30T10:00:00Z';

const minutes = (count: number): number => Date.parse(AT) + count * 60_000;

const time = (count: number): string => new Date(minutes(count)).toISOString();

const document = evidenceDocument(configDocument());

const config = {
  ...document,
  parts: { ...document.parts, ready: { transitions: ['ready-for-agent'], step: 2, since: SINCE } },
} as unknown as TriageConfig;

const CLOSING: MoveMade = {
  ...{ to: 'done', guard: 'solved', at: AT, seenAt: AT, by: 'maintainer' },
  ...{ made: true, landedAt: AT, leftAt: AT },
};

const VERSION = { agent: 'copilot', model: null, effort: null, skillHash: 'skill' };

const READY: MoveMade = { ...CLOSING, to: 'ready-for-agent', guard: 'ready' };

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

const movedWith = (made: MoveMade, ticket: Ticket, events: readonly TicketEvent[]) => {
  const move: OwnMove = { ...made, id: 'one', ticket: ticket.id };
  return { config, move, acts: ticketActs({ config, ticket, events, moves: [move] }) };
};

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
    const { to, guard, at } = CLOSING;
    const records = recordsOf([
      ['12', { ...CLOSING, at: time(9), landedAt: time(2) }],
      ['13', { ...CLOSING, landedAt: time(1) }],
    ]);
    const intents = [
      {
        id: 'open',
        time: at,
        ticket: '14',
        labels: [],
        move: { to, guard, at, version: VERSION, begun: true as const },
      },
    ];
    // ACT
    const actual = ownMoves({ ...records, intents });
    // ASSERT
    expect(actual.map(({ ticket, made }) => [ticket, made])).toEqual([
      ['14', 'unknown'],
      ['13', true],
      ['12', true],
    ]);
  });

  it.each(['solved', 'gone'] as const)('remembers that it closed a ticket as %s', (guard) => {
    // ARRANGE
    const records = recordsOf([['12', { ...CLOSING, guard }]]);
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
    expect(actual).toEqual({ kind: 'whole', landed: minutes(0), leftAt: ticket.updatedAt });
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
    const events = [event('reopened', -1), event('closed', 0, { reason: 'completed' })];
    // ACT
    const actual = reversalOf(movedWith(CLOSING, closed(), events));
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('counts a closed ticket that is open again as taken back, also when no event says so', () => {
    // ARRANGE
    const ticket = { ...waitingTicket(), open: true, updatedAt: time(3) };
    // ACT
    const actual = [CLOSING, { ...CLOSING, made: 'unknown' as const }].map((move) =>
      reversalOf(movedWith(move, ticket, [])),
    );
    // ASSERT
    expect(actual).toEqual([expect.objectContaining({ at: minutes(3), what: 'was reopened' }), undefined]);
  });

  it('does not know the end when GitHub does not say who closed the ticket', () => {
    // ARRANGE
    const events = [event('closed', 0, { actor: undefined, reason: 'completed' })];
    // ACT
    const actual = endOfMove({ config, move: CLOSING, ticket: closed(), events });
    // ASSERT
    expect(actual).toEqual({ kind: 'unclear' });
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
    const events = [event('closed', after, { reason: 'completed' })];
    const actual = landingOf(movedWith(move, closed({ closedAt: minutes(after), updatedAt: time(after) }), events));
    // ASSERT
    expect(actual?.at).toBe(expected);
  });

  it.each([
    ['that nobody touched since', { move: CLOSING, changes: {}, expected: true }],
    ['that somebody touched since', { move: CLOSING, changes: { updatedAt: time(1) }, expected: false }],
    [
      'of which nobody recorded how triage left it',
      { move: { ...CLOSING, leftAt: undefined }, changes: {}, expected: false },
    ],
    ['that is open', { move: CLOSING, changes: { open: true, closedAs: 'reopened' }, expected: false }],
    ['that is open, with an old reason', { move: CLOSING, changes: { open: true }, expected: false }],
    ['with another reason', { move: CLOSING, changes: { closedAs: 'not planned' }, expected: false }],
    ['that has the ready label', { move: READY, changes: { open: true, labels: ['ready-for-agent'] }, expected: true }],
    [
      'that waits again',
      { move: READY, changes: { open: true, labels: ['ready-for-agent', 'needs-triage'] }, expected: false },
    ],
    ['without the ready label', { move: READY, changes: { open: true, labels: [] }, expected: false }],
    ['that was made ready and is closed', { move: READY, changes: { labels: ['ready-for-agent'] }, expected: false }],
  ])('takes the list of tickets for enough about a ticket %s', (_name, { move, changes, expected }) => {
    // ARRANGE
    const ticket = closed({ updatedAt: AT, ...changes });
    // ACT
    const actual = standsAsLeft({ config, move, ticket });
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['the last thing on the ticket', [event('labeled', 0, { label: 'ready-for-agent' })], AT],
    [
      'the last thing before its own removal of the waiting label',
      [event('labeled', 0, { label: 'ready-for-agent' }), event('unlabeled', 0, { label: 'needs-triage' })],
      AT,
    ],
    [
      'followed by somebody else',
      [event('labeled', 0, { label: 'ready-for-agent' }), event('closed', 0, { reason: 'completed' })],
      undefined,
    ],
  ])('records how it left the ticket only when its move is %s', (_name, events, expected) => {
    // ARRANGE
    const ticket = { ...closed({ updatedAt: AT, labels: ['ready-for-agent'] }), open: true };
    // ACT
    const actual = endOfMove({ config, move: READY, ticket, events });
    // ASSERT
    expect(actual).toEqual({ kind: 'whole', landed: minutes(0), leftAt: expected });
  });
});
