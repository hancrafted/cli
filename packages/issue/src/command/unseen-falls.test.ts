import { describe, expect, it } from 'vitest';
import { LEDGER } from '../fixtures/triage-world.impure.ts';
import {
  isClosed,
  kindsIn,
  measure,
  newSince,
  summaryOf,
  triage,
  unsolved,
  withBars,
  world,
} from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const tweak = withBars({ closing: { confirmed: 2 } });

const switchOn = async (subject: Subject) =>
  subject.configure({ moving: { step: 2, since: await newSince(subject) }, tweak });

async function closingByRow() {
  const subject = world({ moving: { step: 1 }, tweak });
  for (const number of [20, 21]) {
    await triage(subject, number, ...M1);
    subject.github.shut(number, 'completed');
    await subject.spend(5000);
  }
  await subject.run('summary', ...M1);
  await switchOn(subject);
  await triage(subject, 30, ...M1);
  return subject;
}

const relabelled = async (subject: Subject, numbers: readonly number[]) => {
  for (const number of numbers) await triage(subject, number);
  for (const number of numbers) subject.github.relabel(number, { add: 'feature', remove: 'bug' });
};

describe('success cases', () => {
  it('acts on after a new since when nothing was overruled', async () => {
    // ARRANGE
    const subject = await closingByRow();
    await switchOn(subject);
    // ACT
    await triage(subject, 31, ...M1);
    // ASSERT
    expect([isClosed(subject, 30), isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([
      true,
      true,
      ['earned'],
    ]);
  });
});

describe('failure cases', () => {
  it('does not act after a new since when the score alone is the bar and no run saw the reopening', async () => {
    // ARRANGE
    const subject = world();
    await triage(subject, 30);
    subject.github.reopen(30);
    subject.configure({ moving: { since: await newSince(subject) } });
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('sets no label after a new since when no run saw that too many were overruled', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 }, evidence: unsolved });
    await relabelled(subject, [20, 21, 22, 23, 24]);
    subject.configure({ labelsSince: await newSince(subject) });
    // ACT
    await triage(subject, 30);
    // ASSERT
    expect([subject.github.tickets.get(30)?.labels, kindsIn(subject, 'labels')]).toEqual([
      ['needs-triage'],
      ['earned', 'fallen'],
    ]);
  });

  it('does not act when the step was 1 between the reopening and the new since', async () => {
    // ARRANGE
    const subject = await closingByRow();
    subject.github.reopen(30);
    subject.configure({ moving: { step: 1 }, tweak });
    await subject.run('summary', ...M1);
    await switchOn(subject);
    // ACT
    await triage(subject, 31, ...M1);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('does not act when only a summary for another model saw the reopening', async () => {
    // ARRANGE
    const subject = await closingByRow();
    subject.github.reopen(30);
    await subject.run('summary', '--model', 'm2');
    await switchOn(subject);
    // ACT
    await triage(subject, 31, ...M1);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('does not act when the reopened ticket could not be read in the run before the new since', async () => {
    // ARRANGE
    const subject = await closingByRow();
    subject.github.reopen(30);
    subject.github.failures.add('api repos/octocat/tools/issues/30/events');
    const held = await triage(subject, 33, ...M1);
    subject.github.failures.clear();
    await switchOn(subject);
    // ACT
    await triage(subject, 31, ...M1);
    // ASSERT
    expect(held.out).toContain('ticket 30, which triage moved to done, cannot be read');
    expect([33, 31].map((number) => isClosed(subject, number))).toEqual([false, false]);
    expect(kindsIn(subject, 'closing')).toEqual(['earned', 'fallen']);
  });

  it('does not act when the fall could not be written down before the new since', async () => {
    // ARRANGE
    let isStopped = false;
    const subject = world({
      fs: (fs) => ({
        write(path, text) {
          if (isStopped && path.startsWith(LEDGER)) throw new Error('no space left');
          fs.write(path, text);
        },
      }),
    });
    await triage(subject, 30);
    subject.github.reopen(30);
    isStopped = true;
    await triage(subject, 31);
    isStopped = false;
    subject.configure({ moving: { since: await newSince(subject) } });
    // ACT
    await triage(subject, 32);
    // ASSERT
    expect([isClosed(subject, 32), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('falls by a missed score that no run saw, also when a met one follows and since is new', async () => {
    // ARRANGE
    const subject = world();
    measure(subject, 'missed', { at: '2026-12-20T00:00:00Z', right: false });
    measure(subject, 'met', { at: '2026-12-21T00:00:00Z' });
    subject.configure({ moving: { since: await newSince(subject) } });
    // ACT
    const actual = await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
    expect(actual.out).toContain('a label score of this version, of 2026-12-20T00:00:00Z, missed its bar');
  });
});

describe('edge cases', () => {
  it('acts again once the bar is met after the fall and since is new after that', async () => {
    // ARRANGE
    const subject = world();
    measure(subject, 'missed', { at: '2026-12-20T00:00:00Z', right: false });
    await triage(subject, 30);
    measure(subject, 'met', { at: new Date(subject.ports.clock.now()).toISOString() });
    await triage(subject, 31);
    subject.configure({ moving: { since: await newSince(subject) } });
    // ACT
    await triage(subject, 32);
    // ASSERT
    expect([30, 31, 32].map((number) => isClosed(subject, number))).toEqual([false, false, true]);
  });

  it('says from when on the overruled decisions count', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 }, evidence: unsolved });
    await relabelled(subject, [20]);
    subject.configure({ labelsSince: await newSince(subject) });
    // ACT
    const actual = await subject.run('summary', ...M1);
    // ASSERT
    const { parts } = await summaryOf(subject, ...M1);
    expect(parts.labels?.now).toBe(2);
    expect(actual.out).toContain('  overruled since 2026-11-02T00:00:00Z, type: 1 of 1, at most 4\n');
  });
});
