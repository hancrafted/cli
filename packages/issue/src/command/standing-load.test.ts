import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { BarConfig } from '../config/config.types.ts';
import { RECORDS } from '../fixtures/triage-world.impure.ts';
import { callsOf, isClosed, newSince, summaryOf, withBars, world } from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const ROW: BarConfig = { confirmed: 20 };

const tweak = withBars({ closing: ROW });

function copyRecords({ ports, github }: Subject, count: number): void {
  const [first] = ports.fs.list(RECORDS) ?? [];
  const read = ports.fs.read(`${RECORDS}/${first?.name}` as AbsolutePath);
  const record = JSON.parse(read.kind === 'text' ? read.text : '{}') as object;
  for (let index = 1; index < count; index++) {
    github.add(2000 + index);
    const copy = { ...record, id: `d${index}`, ticket: String(2000 + index) };
    ports.fs.write(`${RECORDS}/${index}.json` as AbsolutePath, JSON.stringify(copy));
  }
}

async function oldTickets(count: number, end: (subject: Subject, number: number) => void) {
  const subject = world({ moving: { step: 1 }, tweak });
  subject.github.add(2000);
  await subject.run('triage', '2000', '--write', ...M1);
  copyRecords(subject, count);
  for (let index = 0; index < count; index++) {
    await subject.spend(1000);
    end(subject, 2000 + index);
  }
  await subject.spend(5000);
  return subject;
}

const confirmed = (subject: Subject, number: number): void => subject.github.shut(number, 'completed');

const solvedByAPullRequest = (subject: Subject, number: number): void =>
  subject.github.merge(number, number + 3000, { closes: true });

async function switchedOn(subject: Subject) {
  await subject.run('summary', ...M1);
  subject.configure({ moving: { step: 2, since: await newSince(subject) }, tweak });
  subject.github.add(12);
  return subject;
}

const MOST_CALLS = 60;

describe('success cases', () => {
  it.each([40, 200])('acts with at most 60 calls beside %d old confirmed tickets', async (count) => {
    // ARRANGE
    const subject = await switchedOn(await oldTickets(count, confirmed));
    // ACT
    const actual = await callsOf(subject, 'triage', '12', '--write', ...M1);
    // ASSERT
    expect(isClosed(subject, 12)).toBe(true);
    expect(actual.all).toBeLessThanOrEqual(MOST_CALLS);
  });

  it('asks in a run over all tickets for the events of an old ticket once', async () => {
    // ARRANGE
    const subject = await switchedOn(await oldTickets(40, confirmed));
    await subject.run('triage', '12', '--write', ...M1);
    subject.github.relabel(12, { add: 'performance' });
    await subject.spend(5000);
    for (const number of [13, 14, 15]) subject.github.add(number);
    // ACT
    await callsOf(subject, 'triage', '--all', '--write', ...M1);
    // ASSERT
    const events = subject.calls().filter((call) => call.includes('issues/12/events'));
    expect([13, 14, 15].map((number) => isClosed(subject, number))).toEqual([true, true, true]);
    expect(events.length).toBeLessThanOrEqual(3);
  });
});

describe('failure cases', () => {
  it('writes with at most 60 calls beside old tickets of which none counts', async () => {
    // ARRANGE
    const subject = await switchedOn(await oldTickets(120, solvedByAPullRequest));
    // ACT
    const actual = await callsOf(subject, 'triage', '12', '--write', ...M1);
    // ASSERT
    expect(isClosed(subject, 12)).toBe(false);
    expect(actual.all).toBeLessThanOrEqual(MOST_CALLS);
  });
});

describe('edge cases', () => {
  it('reads no old ticket when it writes for a part whose bar was not met', async () => {
    // ARRANGE
    const changes = { moving: { since: '2026-12-01T00:00:00Z' }, tweak };
    const subject = world(changes);
    subject.github.add(20);
    await subject.run('triage', '20', '--write', ...M1);
    subject.github.shut(20, 'completed');
    subject.github.add(12);
    // ACT
    const actual = await callsOf(subject, 'triage', '12', '--write', ...M1);
    // ASSERT
    expect(actual.events).toBe(0);
  });

  it('looks for a row in the newest 100 tickets and says so', async () => {
    // ARRANGE
    const subject = await oldTickets(120, (each, number) =>
      number < 2010 ? confirmed(each, number) : solvedByAPullRequest(each, number),
    );
    // ACT
    const actual = await subject.run('summary', ...M1);
    // ASSERT
    expect(actual.out).toContain('  confirmed: 0 of 20 in a row, not known beyond the newest 100\n');
  });

  it('knows a row that the newest 100 tickets decide', async () => {
    // ARRANGE
    const subject = await oldTickets(100, solvedByAPullRequest);
    // ACT
    const { parts } = await summaryOf(subject, ...M1);
    // ASSERT
    expect(parts.closing).toMatchObject({ confirmed: 0 });
    expect(parts.closing).not.toHaveProperty('confirmedNote');
  });
});
