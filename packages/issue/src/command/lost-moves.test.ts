import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { RECORDS, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const MINUTE = 60_000;

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

type Subject = ReturnType<typeof world>;

const withoutFirstRecord = () => {
  const lost: { path?: string } = {};
  const fs = (memory: Ports['fs']): Partial<Ports['fs']> => ({
    write(path, text, mode) {
      if (path.startsWith(RECORDS) && (lost.path ?? path) === path) {
        lost.path = path;
        throw new Error('ENOSPC: no space left on device');
      }
      memory.write(path, text, mode);
    },
  });
  return world({ fs });
};

const triage = async (subject: Subject, number: number) => {
  subject.github.add(number);
  await subject.run('triage', String(number), '--write');
  await subject.spend(MINUTE);
};

const changedReason = async (): Promise<Subject> => {
  const subject = world();
  const { github } = subject;
  const { before } = github;
  before.set('issue close 12', () => {
    before.set('issue view 12', () => {
      before.clear();
      github.shut(12, 'not planned');
    });
  });
  await triage(subject, 12);
  return subject;
};

describe('success cases', () => {
  it('leaves the part on when the closing of a run with its record stands', async () => {
    // ARRANGE
    const subject = world();
    await triage(subject, 12);
    // ACT
    await triage(subject, 13);
    // ASSERT
    expect([12, 13].map((number) => subject.github.tickets.get(number)?.open)).toEqual([false, false]);
  });
});

describe('failure cases', () => {
  it('holds the part when the closing of a run without a record stands, because nobody knows whose it is', async () => {
    // ARRANGE
    const subject = withoutFirstRecord();
    await triage(subject, 12);
    // ACT
    await triage(subject, 13);
    // ASSERT
    expect([12, 13].map((number) => subject.github.tickets.get(number)?.open)).toEqual([false, true]);
  });

  it('holds the part when the closing of a run without a record was taken back', async () => {
    // ARRANGE
    const subject = withoutFirstRecord();
    await triage(subject, 12);
    subject.github.reopen(12);
    // ACT
    await triage(subject, 13);
    // ASSERT
    expect(subject.github.tickets.get(13)?.open).toBe(true);
    expect((await subject.run('summary')).out).toContain('ticket 12, which triage moved to done, was reopened');
  });
});

describe('edge cases', () => {
  it('holds the part when the reason of its closing was changed at once', async () => {
    // ARRANGE
    const subject = await changedReason();
    // ACT
    await triage(subject, 13);
    // ASSERT
    expect(subject.github.tickets.get(13)?.open).toBe(true);
  });

  it('never closes a ticket again whose reason was changed at once', async () => {
    // ARRANGE
    const subject = await changedReason();
    subject.github.reopen(12);
    await subject.spend(MINUTE);
    subject.configure({ moving: { since: new Date(subject.ports.clock.now()).toISOString() } });
    await subject.spend(MINUTE);
    // ACT
    await subject.run('triage', '12', '--write');
    // ASSERT
    expect(subject.github.tickets.get(12)?.open).toBe(true);
  });
});
