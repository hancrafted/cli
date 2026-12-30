import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { day, VERSION } from '../fixtures/ledger-fixtures.pure.ts';
import type { MoveMade } from '../evidence/move.types.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import type { Decision, Records } from '../record/decision.types.ts';
import { NO_SKILL_ACTS } from '../ticket/skill-comment.pure.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { readRow, readSince } from './read-tickets.impure.ts';
import type { TicketsAsked } from './read-tickets.types.ts';

const config = evidenceDocument(configDocument()) as unknown as TriageConfig;

const NEVER = Number.NEGATIVE_INFINITY;

interface Old {
  readonly decided?: readonly string[];
  readonly model?: string;
  readonly closed?: string;
  readonly refined?: string;
  readonly updatedAt?: string;
  readonly own?: MoveMade;
}

const decisionsOf = (ticket: string, { decided = [day(1)], model = 'm1', own }: Old): readonly Decision[] =>
  decided.map((time) => {
    const decision = {
      ...{ ...VERSION, model, id: `${ticket}-${time}`, time, ticket, kind: 'triaged', milliseconds: 0 },
      ...{
        proposal: { fields: {} },
        finding: { state: 'done' },
        written: { labels: [], comment: 'created', ...(time === decided[0] ? { move: own } : {}) },
      },
    };
    return decision as unknown as Decision;
  });

const eventsOf = ({ closed, refined }: Old): readonly TicketEvent[] => [
  ...(closed === undefined ? [] : [{ kind: 'closed' as const, at: Date.parse(closed), reason: 'completed' }]),
  ...(refined === undefined ? [] : [{ kind: 'labeled' as const, at: Date.parse(refined), label: 'needs-refinement' }]),
];

const stateOf = (id: string, { closed, refined, updatedAt = closed ?? refined ?? day(1) }: Old) =>
  ({
    ...{ id, updatedAt, labels: refined === undefined ? ['needs-triage'] : ['needs-refinement'] },
    ...{ open: closed === undefined, ...(closed === undefined ? {} : { closedAs: 'completed' }) },
  }) as unknown as TicketState;

function given(tickets: Readonly<Record<string, Old>>, failing: readonly string[] = []) {
  const asked: string[] = [];
  const answer = <Answer>(call: string, value: Answer): Promise<Answer> => {
    asked.push(call);
    return failing.includes(call) ? Promise.reject(new Error('502')) : Promise.resolve(value);
  };
  const reader = {
    state: (id: string) => answer(`state ${id}`, stateOf(id, tickets[id] ?? {})),
    events: (id: string) => answer(`events ${id}`, eventsOf(tickets[id] ?? {})),
    skillActs: (id: string) => answer(`skill ${id}`, NO_SKILL_ACTS),
    leftOver: () => [],
    stoppedBy: () => 0,
  };
  const decisions = Object.entries(tickets).flatMap(([id, old]) => decisionsOf(id, old));
  const records: Records = { decisions, intents: [], unreadable: [] };
  const subject: TicketsAsked = { config, records, reader, version: VERSION };
  return { subject, events: () => asked.filter((call) => call.startsWith('events')) };
}

const row = (needed: number, fell = NEVER) => ({ part: 'closing', needed, fell });

const DECIDED_AROUND_SINCE: readonly (readonly [string, Old, readonly string[]])[] = [
  ['with another model', { decided: [day(4)], model: 'm2', closed: day(5) }, []],
  ['before since', { decided: [day(2)], closed: day(5) }, []],
  ['in the second in which since lies', { decided: ['2026-12-03T00:00:00.100Z'], closed: day(5) }, ['1']],
];

describe('success cases', () => {
  it('reads the ticket that changed last first and stops when the row is full', async () => {
    // ARRANGE
    const { subject, events } = given({ 1: { closed: day(3) }, 2: { closed: day(7) }, 3: { closed: day(5) } });
    // ACT
    const actual = await readRow(subject, row(1));
    // ASSERT
    expect([actual, events()]).toEqual([{ tickets: ['2'], from: day(7) }, ['events 2']]);
  });

  it('stops at an overruled ticket', async () => {
    // ARRANGE
    const { subject, events } = given({ 1: { closed: day(3) }, 2: { closed: day(7) }, 3: { refined: day(5) } });
    // ACT
    const actual = await readRow(subject, row(2));
    // ASSERT
    expect([actual.tickets, events()]).toEqual([['2'], ['events 2', 'events 3']]);
  });
});

describe('failure cases', () => {
  it('counts no act that is older than a ticket which was not read', async () => {
    // ARRANGE
    const old = Object.fromEntries(
      Array.from({ length: 100 }, (_, index) => [`${index + 10}`, { closed: day(2), updatedAt: day(9) }]),
    );
    const { subject, events } = given({ ...old, 1: { refined: day(5) } });
    // ACT
    const actual = await readRow(subject, row(1));
    // ASSERT
    expect([actual, events().length]).toEqual([{ tickets: [], isCutOff: true }, 100]);
  });

  it.each(['state 1', 'events 1'])('knows no row when %s fails', async (call) => {
    // ARRANGE
    const { subject } = given({ 1: { closed: day(5) }, 2: { closed: day(3) } }, [call]);
    // ACT
    const actual = await readRow(subject, row(2));
    // ASSERT
    expect(actual).toEqual({ tickets: [], unread: 'ticket 1 cannot be read: 502' });
  });

  it.each(['state 1', 'events 1'])('says which ticket of after since cannot be read when %s fails', async (call) => {
    // ARRANGE
    const { subject } = given({ 1: { decided: [day(4)], closed: day(5) } }, [call]);
    // ACT
    const actual = await readSince(subject, 'closing', day(3));
    // ASSERT
    expect(actual).toEqual({ verdicts: [], unread: 'ticket 1 cannot be read: 502' });
  });
});

describe('edge cases', () => {
  it.each([
    ['one second after the change of that ticket', '2026-12-05T00:00:01.000Z', NEVER],
    ['four seconds after it, which can be two after the overruling', '2026-12-05T00:00:04.000Z', NEVER],
    ['after a fall that came between the two', '2026-12-05T00:00:04.000Z', Date.parse('2026-12-05T00:00:03.000Z')],
  ])('reads an overruled ticket before it counts a confirmation %s', async (_name, closed, fell) => {
    // ARRANGE
    const late = { refined: '2026-12-05T00:00:02.000Z', updatedAt: day(5) };
    const { subject } = given({ 1: { closed }, 2: late });
    // ACT
    const actual = await readRow(subject, row(1, fell));
    // ASSERT
    expect(actual).toEqual({ tickets: [] });
  });

  it('asks for no events of a ticket that nobody touched, or not since the last fall', async () => {
    // ARRANGE
    const { subject, events } = given({ 1: { closed: day(5) }, 2: { updatedAt: '2026-11-30T00:00:00Z' } });
    // ACT
    const actual = [await readRow(subject, row(1, Date.parse(day(6)))), await readSince(subject, 'closing', day(1))];
    // ASSERT
    expect(actual[0]).toEqual({ tickets: [] });
    expect(events()).toEqual(['events 1']);
  });

  it.each([
    ['only once', [day(1)], []],
    ['again', [day(1), day(4)], ['events 1']],
  ])('asks for events of a ticket left as its move made it, decided %s', async (_name, decided, expected) => {
    // ARRANGE
    const at = { at: day(1), landedAt: day(1), leftAt: day(2) };
    const own: MoveMade = { to: 'done', guard: 'solved', by: 'maintainer', made: true, ...at };
    const { subject, events } = given({ 1: { decided, closed: day(2), own } });
    // ACT
    await readRow(subject, row(1));
    // ASSERT
    expect(events()).toEqual(expected);
  });

  it.each(DECIDED_AROUND_SINCE)(
    'reads a ticket that was decided %s only when it counts',
    async (_name, old, expected) => {
      // ARRANGE
      const { subject } = given({ 1: old });
      // ACT
      const actual = await readSince(subject, 'closing', '2026-12-03T00:00:00.900Z');
      // ASSERT
      expect(actual.verdicts.map(({ ticket }) => ticket)).toEqual(expected);
    },
  );

  it('reads no ticket of which only a decision of another version came after since', async () => {
    // ARRANGE
    const { subject, events } = given({ 1: { decided: [day(2)], closed: day(5) } });
    const later = decisionsOf('1', { decided: [day(4)], model: 'm2' });
    const records = { ...subject.records, decisions: [...subject.records.decisions, ...later] };
    // ACT
    await readSince({ ...subject, records }, 'closing', day(3));
    // ASSERT
    expect(events()).toEqual([]);
  });
});
