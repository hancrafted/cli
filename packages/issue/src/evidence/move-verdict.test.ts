import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { Decided, MoveMade, OwnMove } from './move.types.ts';
import { moveVerdict } from './move-verdict.pure.ts';
import { ticketActs } from './ticket-acts.pure.ts';

const AT = '2026-12-30T10:00:00Z';

const MINUTE = 60_000;

const config = evidenceDocument(configDocument()) as unknown as TriageConfig;

const after = (minutes: number): number => Date.parse(AT) + minutes * MINUTE;

const time = (minutes: number): string => new Date(after(minutes)).toISOString();

const DONE: MoveMade = { to: 'done', guard: 'solved', at: AT, seenAt: AT, by: 'maintainer', made: 'unknown' };

const READY: MoveMade = { ...DONE, to: 'ready-for-agent', guard: 'ready' };

const landed = (move: MoveMade, minutes: number): MoveMade => ({ ...move, made: true, landedAt: time(minutes) });

const closed = (at: number, reason = 'completed', more: Partial<TicketEvent> = {}): TicketEvent => ({
  ...{ kind: 'closed', at: after(at), reason, actor: 'maintainer' },
  ...more,
});

const reopened = (at: number): TicketEvent => ({ kind: 'reopened', at: after(at), actor: 'maintainer' });

const labeled = (at: number, label = 'ready-for-agent'): TicketEvent => ({
  ...{ kind: 'labeled', at: after(at), label, actor: 'maintainer' },
});

const unlabeled = (at: number, label = 'ready-for-agent'): TicketEvent => ({
  ...labeled(at, label),
  kind: 'unlabeled',
});

interface Case {
  readonly to?: string;
  readonly move?: MoveMade;
  readonly later?: MoveMade;
  readonly events: readonly TicketEvent[];
}

function ticketAfter(events: readonly TicketEvent[]) {
  const last = events.findLast(({ kind }) => kind === 'closed' || kind === 'reopened');
  const updatedAt = new Date(events.at(-1)?.at ?? after(0)).toISOString();
  const state = last?.kind === 'closed' ? { open: false, closedAs: last.reason, closedAt: last.at } : {};
  return { ...waitingTicket(), ...state, updatedAt };
}

function verdictFor({ move, to = move?.to ?? 'done', later, events }: Case) {
  const decided = { id: 'one', time: AT, to, from: after(0), move } as unknown as Decided;
  const moves: readonly OwnMove[] = [
    ...(move === undefined ? [] : [{ ...move, id: 'one', ticket: '12' }]),
    ...(later === undefined ? [] : [{ ...later, id: 'two', ticket: '12' }]),
  ];
  const ticket = ticketAfter(events);
  return moveVerdict({ config, acts: ticketActs({ config, ticket, events, moves }), decided });
}

function judged(given: Case) {
  const { actedAt: _actedAt, ...verdict } = verdictFor(given);
  return verdict;
}

const PULL_REQUEST = { change: { name: 'pull request 51', at: after(1) } };

describe('success cases', () => {
  it.each<[string, Case]>([
    ['a proposed closing that a human made', { events: [closed(1)] }],
    ['a proposed ready that a human gave', { to: 'ready-for-agent', events: [labeled(1)] }],
    ['a proposed ready that was given and built', { to: 'ready-for-agent', events: [labeled(1), closed(2)] }],
    ['an own ready ticket that was built', { move: landed(READY, 0), events: [labeled(0), closed(2)] }],
    [
      'an own ready ticket that a pull request built',
      { move: landed(READY, 0), events: [labeled(0), closed(2, 'completed', PULL_REQUEST)] },
    ],
    [
      'a ready ticket that got another state only after it was built',
      { to: 'ready-for-agent', events: [labeled(1), closed(2), labeled(3, 'needs-refinement')] },
    ],
    [
      'a ticket called gone that a human closed after a pull request',
      { to: 'no-longer-applicable', events: [closed(1, 'not planned', PULL_REQUEST)] },
    ],
    ['a proposed closing that a colleague made', { events: [closed(1, 'completed', { actor: 'octocat' })] }],
    ['a closing by hand after a move that failed', { move: DONE, events: [closed(11)] }],
    [
      'a closing after a pull request that was merged before the decision',
      { events: [closed(1, 'completed', { change: { name: 'pull request 51', at: after(-1) } })] },
    ],
  ])('confirms %s', (_name, given) => {
    // ARRANGE
    const subject = given;
    // ACT
    const actual = judged(subject);
    // ASSERT
    expect(actual).toEqual({ verdict: 'confirmed' });
  });
});

describe('failure cases', () => {
  it.each<[string, Case]>([
    ['a wrong closing before the right one', { events: [closed(1, 'not planned'), reopened(2), closed(3)] }],
    [
      'another state before an own move',
      { events: [labeled(1, 'needs-refinement'), closed(20)], later: landed(DONE, 20) },
    ],
    [
      'a closing as not planned before an own move',
      { events: [closed(1, 'not planned'), reopened(2), closed(20)], later: landed(DONE, 20) },
    ],
    ['the reopening of a later own closing', { events: [closed(20), reopened(21)], later: landed(DONE, 20) }],
    [
      'a ready label that was taken back and given again',
      { to: 'ready-for-agent', events: [labeled(1), unlabeled(2), labeled(3)] },
    ],
    [
      'an own ready ticket that was closed as not planned, reopened and built',
      { move: landed(READY, 0), events: [labeled(0), closed(1, 'not planned'), reopened(2), closed(3)] },
    ],
    [
      'a closing as not planned after a move that failed',
      { move: DONE, events: [closed(1, 'not planned'), reopened(2)] },
    ],
    [
      'a pull request that solved a ticket which was called gone',
      { to: 'no-longer-applicable', events: [closed(1, 'completed', PULL_REQUEST)] },
    ],
    ['a pull request that did not solve it for good', { events: [closed(1, 'completed', PULL_REQUEST), reopened(2)] }],
    ['a closing before the own ready label landed', { move: landed(READY, 2), events: [closed(1), labeled(2)] }],
    [
      'an own ready ticket that was built, reopened and sent back to wait',
      {
        move: landed(READY, 0),
        events: [labeled(0), closed(1), unlabeled(2), reopened(3), labeled(4, 'needs-triage')],
      },
    ],
    ['a proposed ready that was closed without the label', { to: 'ready-for-agent', events: [closed(1)] }],
    [
      'a closing as not planned before the own ready label landed',
      { move: READY, events: [closed(1, 'not planned'), labeled(2)] },
    ],
  ])('stays overruled by %s', (_name, given) => {
    // ARRANGE
    const subject = given;
    // ACT
    const actual = judged(subject);
    // ASSERT
    expect(actual).toEqual({ verdict: 'overruled' });
  });

  it.each<[string, Case, string]>([
    [
      'when a pull request closed the ticket after the decision',
      { events: [closed(1, 'completed', PULL_REQUEST)] },
      'pull request 51 closed it after the decision',
    ],
    ['when it was closed as a duplicate', { events: [closed(1, 'duplicate')] }, 'it was closed as duplicate'],
    [
      'when GitHub does not say who made the move of unknown end',
      { move: DONE, events: [closed(1, 'completed', { actor: undefined })] },
      'nobody can tell whether triage made the move',
    ],
    [
      'when the record does not say who triage was',
      { move: { ...DONE, by: undefined }, events: [closed(1)] },
      'nobody can tell whether triage made the move',
    ],
    ['of a move that GitHub does not show', { move: DONE, events: [] }, 'GitHub shows no end of the move'],
    [
      'of a closing after an own move of unknown end',
      { move: DONE, events: [closed(9)] },
      'nobody can tell whether triage made the move',
    ],
    [
      'of a ready ticket that was closed after a closing of unknown end',
      { move: landed(READY, 1), events: [labeled(1), closed(5)], later: DONE },
      'nobody can tell whether triage made the move',
    ],
    [
      'of a move that is made by half',
      { move: { ...READY, made: 'half' }, events: [labeled(1)] },
      'triage moved it only by half',
    ],
  ])('makes no claim %s', (_name, given, why) => {
    // ARRANGE
    const subject = given;
    // ACT
    const actual = judged(subject);
    // ASSERT
    expect(actual).toEqual({ verdict: 'unknown', why });
  });
});

describe('edge cases', () => {
  it.each<[string, Case]>([
    ['an own closing that stands', { move: landed(DONE, 1), events: [closed(1)] }],
    ['an own closing that a human made again', { move: landed(DONE, 1), events: [closed(1), closed(3)] }],
    [
      'an own closing that got the label of another state',
      { move: landed(DONE, 1), events: [closed(1), labeled(2, 'needs-refinement')] },
    ],
    ['a proposed closing of a ticket that waits again', { events: [labeled(1, 'needs-triage')] }],
    ['an own ready ticket that stands', { move: landed(READY, 1), events: [unlabeled(1, 'needs-triage'), labeled(1)] }],
    ['a proposed closing that triage made later', { events: [closed(20)], later: landed(DONE, 20) }],
    [
      'a proposed ready that triage gave later and that was built',
      { to: 'ready-for-agent', events: [labeled(20), closed(30)], later: landed(READY, 20) },
    ],
    [
      'an own ready ticket that was built and reopened',
      { move: landed(READY, 0), events: [labeled(0), closed(2), reopened(3)] },
    ],
    ['a duplicate that was reopened', { events: [closed(1, 'duplicate'), reopened(2)] }],
    ['nothing', { events: [] }],
  ])('leaves the decision open after %s', (_name, given) => {
    // ARRANGE
    const subject = given;
    // ACT
    const actual = judged(subject);
    // ASSERT
    expect(actual).toEqual({ verdict: 'open' });
  });

  it.each<[string, Case, number]>([
    [
      'the first confirmation, also when the ticket is built later',
      { to: 'ready-for-agent', events: [labeled(1), closed(9)] },
      1,
    ],
    [
      'the first overruling, also when work goes on after it',
      { events: [closed(1), reopened(2), closed(8), reopened(9)] },
      2,
    ],
  ])('gives the time of %s', (_name, given, minutes) => {
    // ARRANGE
    const subject = given;
    // ACT
    const actual = verdictFor(subject);
    // ASSERT
    expect(actual.actedAt).toBe(after(minutes));
  });

  it('does not take the closing before its own ready label for a word on it', () => {
    // ARRANGE
    const events = [closed(-1), reopened(-1), labeled(1)];
    // ACT
    const actual = judged({ move: landed(READY, 1), events });
    // ASSERT
    expect(actual).toEqual({ verdict: 'open' });
  });

  it.each([
    ['closed as not planned', { open: false, closedAs: 'not planned' }, 'overruled'],
    ['open again', { open: true, closedAs: 'reopened' }, 'overruled'],
    ['closed as completed', { open: false, closedAs: 'completed' }, 'open'],
  ])('believes the state of today when no event says that an own closing is %s', (_name, state, verdict) => {
    // ARRANGE
    const ticket = { ...waitingTicket(), ...state, updatedAt: time(5) };
    const move = landed(DONE, 1);
    const own = [{ ...move, id: 'one', ticket: '12' }];
    const acts = ticketActs({ config, ticket, events: [], moves: own });
    // ACT
    const { actedAt: _actedAt, ...actual } = moveVerdict({
      config,
      acts,
      decided: { to: 'done', id: 'one', from: after(0), move } as Decided,
    });
    // ASSERT
    expect(actual).toEqual({ verdict });
  });
});
