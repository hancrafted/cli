import { describe, expect, it } from 'vitest';
import { ticketReader } from './ticket-reader.impure.ts';
import type { EventsOfTicket } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { Tracker } from './tracker.types.ts';

const at = (second: number): string => `2026-12-30T10:00:${String(second).padStart(2, '0')}Z`;

function trackerWith(changed: Record<string, number>, listed = Object.keys(changed)) {
  const asked: string[] = [];
  const stateOf = (id: string) => ({ id, updatedAt: at(changed[id] ?? 0) }) as TicketState;
  const tracker = {
    async states() {
      asked.push('list');
      return listed.map(stateOf);
    },
    async read(id: string) {
      asked.push(`read ${id}`);
      return stateOf(id);
    },
    async eventsWithChanges(id: string) {
      asked.push(`events ${id}`);
      return [];
    },
  } as unknown as Tracker;
  const files = new Map<string, EventsOfTicket>();
  const kept = {
    read: (id: string) => files.get(id),
    save: (id: string, item: EventsOfTicket) => void files.set(id, item),
  };
  return { asked, readerNow: (mostCalls?: number) => ticketReader({ tracker, kept, mostCalls }) };
}

const settledEach = (reads: readonly Promise<unknown>[]) =>
  Promise.allSettled(reads).then((all) => all.map(({ status }) => status === 'fulfilled'));

describe('success cases', () => {
  it('asks once in one answer for the list and for the events of a ticket', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 2 });
    const reader = readerNow();
    // ACT
    for (const id of ['1', '2', '1']) await reader.state(id);
    for (const id of ['2', '2']) await reader.events(id);
    // ASSERT
    expect(asked).toEqual(['list', 'events 2']);
  });

  it('asks in a later answer for the list again and only for the events of a changed ticket', async () => {
    // ARRANGE
    const changed: Record<string, number> = { 1: 1, 2: 2, 3: 9 };
    const { asked, readerNow } = trackerWith(changed);
    for (const id of ['1', '2']) await readerNow().events(id);
    asked.length = 0;
    changed[2] = 5;
    const reader = readerNow();
    // ACT
    for (const id of ['1', '2']) await reader.events(id);
    // ASSERT
    expect(asked).toEqual(['list', 'events 2']);
  });
});

describe('failure cases', () => {
  it('reads the events also when the list cannot be read', async () => {
    // ARRANGE
    const failing = { states: () => Promise.reject(new Error('502')), eventsWithChanges: async () => [] };
    const kept = { read: () => undefined, save: () => undefined };
    const reader = ticketReader({ tracker: failing as unknown as Tracker, kept });
    // ACT
    const actual = await reader.events('1');
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('asks no more often than it may, and names each ticket that is left once', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 1, 3: 1, 4: 9 }, ['1', '2', '3']);
    const reader = readerNow(5);
    // ACT
    const actual = [
      ...(await settledEach(['1', '2', '3', '3'].map((id) => reader.events(id)))),
      ...(await settledEach(['4', '4'].map((id) => reader.state(id)))),
    ];
    // ASSERT
    expect(actual).toEqual([true, true, false, false, false, false]);
    expect([asked, reader.leftOver()]).toEqual([
      ['list', 'events 1', 'events 2'],
      ['3', '4'],
    ]);
  });
});

describe('edge cases', () => {
  it('reads a ticket that the list does not hold on its own, and once', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 2 }, ['1']);
    const reader = readerNow();
    // ACT
    const actual = await Promise.all([reader.state('2'), reader.state('2')]);
    // ASSERT
    expect([actual.map(({ id }) => id), asked]).toEqual([
      ['2', '2'],
      ['list', 'read 2'],
    ]);
  });

  it.each([
    [1, true],
    [3, true],
    [4, false],
  ])('asks again for a ticket of second 1 while the newest change is of second %d: %s', async (newest, isAsked) => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: newest });
    await readerNow().events('1');
    asked.length = 0;
    // ACT
    await readerNow().events('1');
    // ASSERT
    expect(asked.includes('events 1')).toBe(isAsked);
  });

  it('needs no call for a ticket whose events are kept, also when it may ask no more', async () => {
    // ARRANGE
    const { readerNow } = trackerWith({ 1: 1, 2: 9 });
    await readerNow().events('1');
    const reader = readerNow(1);
    // ACT
    const actual = await reader.events('1');
    // ASSERT
    expect([actual, reader.leftOver()]).toEqual([[], []]);
  });
});
