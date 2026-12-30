import { describe, expect, it } from 'vitest';
import { ticketReader } from './ticket-reader.impure.ts';
import type { Kept, KeptReads, ReadAt } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { Tracker } from './tracker.types.ts';

const at = (second: number): string => `2026-12-30T10:00:${String(second).padStart(2, '0')}Z`;

function keptInMemory(): Kept<ReadAt> {
  const files = new Map<string, ReadAt>();
  return { read: (id) => files.get(id), save: (id, item) => void files.set(id, item) };
}

const marked = (author: string, label: string) => ({
  author,
  writtenAt: at(1),
  text: `<!-- hancrafted skill triage-ticket {"set":["${label}"],"removed":[]} -->`,
});

function trackerWith(
  changed: Record<string, number>,
  listed = Object.keys(changed),
  duringEvents: () => Promise<unknown> = async () => undefined,
) {
  const asked: string[] = [];
  const said: Record<string, readonly ReturnType<typeof marked>[]> = {};
  const stateOf = (id: string) => ({ id, updatedAt: at(changed[id] ?? 0) }) as TicketState;
  const tracker = {
    async states() {
      asked.push('list');
      return listed.map(stateOf);
    },
    async read(id: string) {
      asked.push(`read ${id}`);
      return { ...stateOf(id), comments: said[id] ?? [] };
    },
    async mayWrite(author: string) {
      asked.push(`permission ${author}`);
      return author === 'maintainer';
    },
    async eventsWithChanges(id: string) {
      asked.push(`events ${id}`);
      await duringEvents();
      return [];
    },
  } as unknown as Tracker;
  const kept = { events: keptInMemory(), skillActs: keptInMemory() } as unknown as KeptReads;
  return { asked, said, readerNow: (mostCalls?: number) => ticketReader({ tracker, kept, mostCalls }) };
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
  it('trusts only the mark of an author who may write', async () => {
    // ARRANGE
    const { said, readerNow } = trackerWith({ 1: 1 });
    said[1] = [marked('maintainer', 'bug'), marked('octocat', 'feature')];
    // ACT
    const actual = await readerNow().skillActs('1');
    // ASSERT
    expect([actual.said.set, actual.trusted.set]).toEqual([['bug', 'feature'], ['bug']]);
  });

  it('leaves a ticket for the next run when the permission of an author does not fit in any more', async () => {
    // ARRANGE
    const { said, readerNow } = trackerWith({ 1: 1 });
    said[1] = [marked('maintainer', 'bug')];
    const reader = readerNow(2);
    // ACT
    const actual = await settledEach([reader.skillActs('1')]);
    // ASSERT
    expect([actual, reader.leftOver()]).toEqual([[false], ['1']]);
  });

  it('reads the events also when the list cannot be read', async () => {
    // ARRANGE
    const failing = { states: () => Promise.reject(new Error('502')), eventsWithChanges: async () => [] };
    const nothing = { read: () => undefined, save: () => undefined };
    const kept = { events: nothing, skillActs: nothing };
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
  it('asks once for the acts of the skill, and again only after the ticket changed', async () => {
    // ARRANGE
    const changed: Record<string, number> = { 1: 1, 2: 9 };
    const { asked, said, readerNow } = trackerWith(changed);
    said[1] = [marked('maintainer', 'bug'), marked('maintainer', 'feature')];
    const reader = readerNow();
    for (const id of ['1', '1']) await reader.skillActs(id);
    await readerNow().skillActs('1');
    changed[1] = 5;
    // ACT
    await readerNow().skillActs('1');
    // ASSERT
    const each = ['read 1', 'permission maintainer'];
    expect(asked.filter((call) => call !== 'list')).toEqual([...each, ...each]);
  });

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
    ['nothing changed', 1, ['list', 'read 2']],
    ['it changed', 3, ['list', 'read 2', 'events 2']],
  ])('asks for the events of a ticket that the list does not hold again only when %s', async (_name, second, calls) => {
    // ARRANGE
    const changed: Record<string, number> = { 1: 9, 2: 1 };
    const { asked, readerNow } = trackerWith(changed, ['1']);
    await readerNow().events('2');
    asked.length = 0;
    changed[2] = second;
    // ACT
    await readerNow().events('2');
    // ASSERT
    expect(asked).toEqual(calls);
  });

  it('takes the time of each ticket that it read for the newest that GitHub showed', async () => {
    // ARRANGE
    const { asked, readerNow } = trackerWith({ 1: 1, 2: 5, 3: 9 }, ['1']);
    const reader = readerNow();
    for (const id of ['2', '3']) await reader.state(id);
    for (const id of ['2', '3']) await reader.events(id);
    asked.length = 0;
    // ACT
    for (const id of ['2', '3']) await readerNow().events(id);
    // ASSERT
    expect(asked.filter((call) => call.startsWith('events'))).toEqual(['events 3']);
  });

  it.each([
    ['tickets that the list does not hold took every call', ['1'], 3],
    ['the list holds every ticket', ['1', '2', '3', '4'], 0],
  ])('says how many tickets stop it from reading on when %s', async (_name, listed, expected) => {
    // ARRANGE
    const { readerNow } = trackerWith({ 1: 9, 2: 1, 3: 1, 4: 1 }, listed);
    const reader = readerNow(3);
    for (const id of ['2', '3']) await reader.state(id);
    // ACT
    await settledEach(['2', '3', '4'].map((id) => reader.events(id)));
    // ASSERT
    expect(reader.stoppedBy()).toBe(expected);
  });

  it('names no ticket that stops it when it kept the events of one, because the next run then reads on', async () => {
    // ARRANGE
    const { readerNow } = trackerWith({ 1: 9, 2: 1, 3: 1 }, ['1']);
    const reader = readerNow(5);
    await reader.events('2');
    // ACT
    const actual = await settledEach([reader.events('3')]);
    // ASSERT
    expect([actual, reader.leftOver(), reader.stoppedBy()]).toEqual([[false], ['3'], 0]);
  });

  it('keeps no events when a newer change is seen only while they are read', async () => {
    // ARRANGE
    const others: (() => Promise<unknown>)[] = [];
    const { asked, readerNow } = trackerWith({ 2: 1, 3: 9 }, ['2'], async () => others.pop()?.());
    const reader = readerNow();
    others.push(() => reader.state('3'));
    await reader.events('2');
    // ACT
    await readerNow().events('2');
    // ASSERT
    expect(asked.filter((call) => call === 'events 2')).toHaveLength(2);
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
