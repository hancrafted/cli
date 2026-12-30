import type { AbsolutePath } from '@hancrafted/kernel';
import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { INTENTS, RECORDS, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const HOUR = 3_600_000;

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

type Subject = ReturnType<typeof world>;

const closeOwn = async (subject: Subject, ...numbers: readonly number[]) => {
  for (const number of numbers) {
    subject.github.add(number);
    await subject.run('triage', String(number), '--write');
    await subject.spend(60_000);
  }
};

const callsOf = async (subject: Subject, ...argv: string[]): Promise<readonly string[]> => {
  const before = subject.calls().length;
  await subject.run(...argv);
  return subject.calls().slice(before);
};

const isOpen = ({ github }: Subject, number: number) => github.tickets.get(number)?.open;

describe('success cases', () => {
  it('asks as often after thirty own closings that stand as after one', async () => {
    // ARRANGE
    const few = world();
    const many = world();
    await closeOwn(few, 30);
    await closeOwn(many, ...Array.from({ length: 30 }, (_, index) => index + 30));
    few.github.add(12);
    many.github.add(12);
    // ACT
    const actual = [await callsOf(few, 'triage', '12', '--write'), await callsOf(many, 'triage', '12', '--write')];
    // ASSERT
    expect(actual[1]).toEqual(actual[0]);
    expect(actual[1]?.filter((call) => call.includes('--state all'))).toHaveLength(1);
  });

  it('does not hold a part for a ready ticket that was built', async () => {
    // ARRANGE
    const subject = world({ evidence: {} });
    await closeOwn(subject, 12);
    subject.github.shut(12, 'completed');
    subject.github.relabel(12, { remove: 'ready-for-agent' });
    // ACT
    await closeOwn(subject, 13);
    // ASSERT
    expect(subject.github.tickets.get(13)?.labels).toContain('ready-for-agent');
  });
});

describe('failure cases', () => {
  it('reads the events of only those own tickets that somebody touched since the move', async () => {
    // ARRANGE
    const subject = world({ evidence: {} });
    const numbers = Array.from({ length: 40 }, (_, index) => index + 20);
    await closeOwn(subject, ...numbers);
    for (const number of [20, 30, 40]) subject.github.relabel(number, { add: 'performance' });
    subject.github.add(12);
    // ACT
    const actual = await callsOf(subject, 'triage', '12', '--write');
    // ASSERT
    const holds = actual.filter((call) => call.includes('--state all') || /issues\/[2-5]\d\/events/.test(call));
    expect(holds).toHaveLength(4);
    expect(subject.github.tickets.get(12)?.labels).toContain('ready-for-agent');
  });

  it.each([
    [
      'a ready ticket was closed as not planned and reopened',
      {},
      (subject: Subject) => {
        subject.github.shut(12, 'not planned');
        subject.github.reopen(12);
      },
    ],
    [
      'a ready label was taken away and given back',
      {},
      (subject: Subject) => {
        subject.github.relabel(12, { remove: 'ready-for-agent' });
        subject.github.relabel(12, { add: 'ready-for-agent' });
      },
    ],
    [
      'a closed ticket was reopened and closed again',
      { run: () => ({ exitCode: 10 }) },
      (subject: Subject) => {
        subject.github.reopen(12);
        subject.github.shut(12, 'completed');
      },
    ],
  ])('stays held after %s', async (_name, evidence, act) => {
    // ARRANGE
    const subject = world({ evidence });
    await closeOwn(subject, 12);
    act(subject);
    await subject.spend(60_000);
    // ACT
    await closeOwn(subject, 13);
    // ASSERT
    expect(subject.github.tickets.get(13)).toMatchObject({
      open: true,
      labels: ['needs-triage', 'bug', 'domain:markdown'],
    });
  });

  it('holds a part for each move that was taken back, however the clock of this machine goes', async () => {
    // ARRANGE
    const behind = world({ evidence: {} });
    const ahead = world({ evidence: {} });
    behind.github.useClock(() => behind.ports.clock.now() + HOUR);
    ahead.github.useClock(() => ahead.ports.clock.now() - HOUR);
    // ACT
    for (const subject of [behind, ahead]) {
      await closeOwn(subject, 12);
      subject.github.relabel(12, { remove: 'ready-for-agent' });
      await closeOwn(subject, 13);
    }
    // ASSERT
    const waits = [behind, ahead].map(({ github }) => github.tickets.get(13)?.labels.includes('needs-triage'));
    expect(waits).toEqual([true, true]);
  });

  it('counts a reopening in the same second as later than the closing', async () => {
    // ARRANGE
    const subject = world();
    subject.github.add(12);
    await subject.run('triage', '12', '--write');
    subject.github.reopen(12);
    // ACT
    await closeOwn(subject, 13);
    // ASSERT
    expect(isOpen(subject, 13)).toBe(true);
  });

  it('holds a part while GitHub does not list the tickets, and the summary says so', async () => {
    // ARRANGE
    const subject = world();
    await closeOwn(subject, 12);
    subject.github.failures.add('issue list');
    await closeOwn(subject, 13);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(isOpen(subject, 13)).toBe(true);
    expect(actual.out).toContain('closing behaves as on step 1, because ticket 12');
  });

  it('holds only the part whose move was taken back', async () => {
    // ARRANGE
    const code = { now: 20 };
    const subject = world({ evidence: { run: () => ({ exitCode: code.now }) } });
    await closeOwn(subject, 12);
    subject.github.relabel(12, { remove: 'ready-for-agent' });
    code.now = 10;
    // ACT
    await closeOwn(subject, 13);
    // ASSERT
    const { held } = JSON.parse((await subject.run('summary', '--json')).out) as { readonly held: readonly string[] };
    expect([isOpen(subject, 13), held.length]).toEqual([false, 1]);
  });
});

describe('edge cases', () => {
  it.each(['2026-12-30T10:00:03Z', '2026-12-30T10:00:03.900Z', '2026-12-30T12:00:03+02:00', '2026-12-30T10:00:04Z'])(
    'with since %s, a move of 10:00:03 that was taken back holds the part',
    async (since) => {
      // ARRANGE
      const subject = world();
      await closeOwn(subject, 12);
      subject.github.reopen(12);
      subject.configure({ moving: { since } });
      // ACT
      await closeOwn(subject, 13);
      // ASSERT
      expect(isOpen(subject, 13)).toBe(true);
    },
  );

  it('stays held after a new since by an own ticket that cannot be read any more', async () => {
    // ARRANGE
    const subject = world();
    await closeOwn(subject, 12);
    subject.github.tickets.delete(12);
    const gone = await subject.run('summary');
    subject.configure({ moving: { since: '2026-12-30T10:00:30Z' }, labelsSince: '2026-12-30T10:00:30Z' });
    // ACT
    await closeOwn(subject, 13);
    // ASSERT
    expect(gone.out).toContain(
      'closing behaves as on step 1, because ticket 12, which triage moved to done, cannot be',
    );
    expect(isOpen(subject, 13)).toBe(true);
  });

  it('acts again once the files of a deleted ticket are removed', async () => {
    // ARRANGE
    const subject = world();
    await closeOwn(subject, 12);
    subject.github.tickets.delete(12);
    await closeOwn(subject, 13);
    for (const folder of [RECORDS, INTENTS])
      for (const { name } of subject.ports.fs.list(folder) ?? [])
        if (name.includes('-12-')) subject.ports.fs.remove(`${folder}/${name}` as AbsolutePath);
    // ACT
    await closeOwn(subject, 14);
    // ASSERT
    expect([13, 14].map((number) => isOpen(subject, number))).toEqual([true, false]);
  });

  it('reads no ticket for the holds without the tracker', async () => {
    // ARRANGE
    const subject = world();
    await closeOwn(subject, 12);
    // ACT
    const actual = await callsOf(subject, 'summary', '--offline');
    // ASSERT
    expect(actual).toEqual([]);
  });
});
