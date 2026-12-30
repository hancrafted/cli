import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { OwnMove } from './move.types.ts';
import { ticketActs } from './ticket-acts.pure.ts';

const config = evidenceDocument(configDocument()) as unknown as TriageConfig;

const START = Date.parse('2026-12-30T10:00:00Z');

const TEN_MINUTES = 600;

const at = (seconds: number): number => START + seconds * 1000;

const time = (seconds: number): string => new Date(at(seconds)).toISOString();

const closed = (seconds: number, more: Partial<TicketEvent> = {}): TicketEvent => ({
  ...{ kind: 'closed', at: at(seconds), actor: 'maintainer', reason: 'completed' },
  ...more,
});

const reopened = (seconds: number): TicketEvent => ({ kind: 'reopened', at: at(seconds), actor: 'maintainer' });

const unknownEnd = (id: string, seconds: number, ticket = '12'): OwnMove => ({
  ...{ id, ticket, to: 'done', guard: 'solved', at: time(seconds), seenAt: time(seconds) },
  ...{ by: 'maintainer', made: 'unknown' },
});

const madeAt = (seconds: number): OwnMove => ({ ...unknownEnd('known', 0), made: true, landedAt: time(seconds) });

function actsOf(moves: readonly OwnMove[], events: readonly TicketEvent[], state: Partial<TicketState> = {}) {
  const isClosed = events.findLast(({ kind }) => kind === 'closed' || kind === 'reopened')?.kind === 'closed';
  const today = isClosed ? { open: false, closedAs: 'completed' } : {};
  const ticket = { ...waitingTicket(), updatedAt: time(TEN_MINUTES * 2), ...today, ...state };
  const acts = ticketActs({ config, ticket, events, moves });
  return acts.map(({ kind, doneBy, move }) => [kind, doneBy, move]);
}

describe('success cases', () => {
  it.each([
    [
      'at the recorded time and not the next one',
      { landed: 1, events: [closed(1), closed(2)], expected: ['known', undefined] },
    ],
    [
      'nearest to the recorded time and not an earlier one',
      { landed: 2, events: [closed(0), closed(3)], expected: [undefined, 'known'] },
    ],
    ['that GitHub shows 2 seconds late', { landed: 1, events: [closed(3)], expected: ['known'] }],
  ])('takes for its own the closing %s', (_name, { landed, events, expected }) => {
    // ARRANGE
    const moves = [madeAt(landed)];
    // ACT
    const actual = actsOf(moves, events);
    // ASSERT
    expect(actual.map(([, , move]) => move)).toEqual(expected);
  });

  it('gives a closing to the newest move that can have made it', () => {
    // ARRANGE
    const moves = [unknownEnd('first', 0), unknownEnd('second', 60)];
    // ACT
    const actual = actsOf(moves, [closed(120)]);
    // ASSERT
    expect(actual).toEqual([['closed', 'unclear', 'second']]);
  });
});

describe('failure cases', () => {
  it('does not know whose closing came after a move of unknown end, also with the same login', () => {
    // ARRANGE
    const moves = [unknownEnd('one', 0)];
    // ACT
    const actual = actsOf(moves, [closed(1)]);
    // ASSERT
    expect(actual).toEqual([['closed', 'unclear', 'one']]);
  });

  it.each([
    ['from before the move', closed(-1), '12'],
    ['from 10 minutes and a second after the move', closed(TEN_MINUTES + 1), '12'],
    ['by a pull request', closed(1, { change: { name: 'pull request 51', at: at(1) } }), '12'],
    ['on another ticket', closed(1), '13'],
    ['by somebody else', closed(1, { actor: 'octocat' }), '12'],
  ])('takes no closing %s for its own', (_name, event, ticket) => {
    // ARRANGE
    const moves = [unknownEnd('one', 0, ticket)];
    // ACT
    const actual = actsOf(moves, [event]);
    // ASSERT
    expect(actual).toEqual([['closed', 'human', undefined]]);
  });
});

describe('edge cases', () => {
  it('puts a landing that GitHub does not show before what came after it', () => {
    // ARRANGE
    const moves = [madeAt(1)];
    // ACT
    const actual = actsOf(moves, [reopened(60)]);
    // ASSERT
    expect(actual).toEqual([
      ['closed', 'triage', 'known'],
      ['reopened', 'human', undefined],
    ]);
  });

  it('adds no act for a ticket that was read before its last event', () => {
    // ARRANGE
    const state = { open: true, closedAs: undefined, updatedAt: time(0) };
    // ACT
    const actual = actsOf([], [closed(60)], state);
    // ASSERT
    expect(actual).toEqual([['closed', 'human', undefined]]);
  });
});
