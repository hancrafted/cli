import { describe, expect, it } from 'vitest';
import { ticketReaders } from './ticket-reader.impure.ts';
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
  return { asked, readerNow: ticketReaders(tracker) };
}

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
    const reader = ticketReaders(failing as unknown as Tracker)();
    // ACT
    const actual = await reader.events('1');
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('reads a ticket that the list does not hold on its own', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 2 }, ['1']);
    // ACT
    const actual = await readerNow().state('2');
    // ASSERT
    expect([actual.id, asked]).toEqual(['2', ['list', 'read 2']]);
  });

  it('asks again for the events of the ticket that changed last, which can change again in the same second', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 1 });
    // ACT
    for (const reader of [readerNow(), readerNow()]) await reader.events('1');
    // ASSERT
    expect(asked).toEqual(['list', 'events 1', 'list', 'events 1']);
  });
});
