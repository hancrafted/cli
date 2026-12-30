import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { LEDGER, SCORES } from '../fixtures/triage-world.impure.ts';
import { kindsIn, ledgerIn, newSince, timeIn, triage, withBars, world } from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const MINUTE = 60_000;

const choice = (value: string) => ({ value, reason: 'r', quote: 't' });

const ANSWER = { fields: { type: [choice('bug')], domain: [choice('none')], concern: [] } };

const EVENTS_OF_30 = 'api repos/octocat/tools/issues/30/events';

async function closedAndReopened(subject: Subject = world()) {
  await triage(subject, 30);
  subject.github.reopen(30);
  await subject.spend(MINUTE);
  return subject;
}

async function scored(subject: Subject, ...flags: string[]) {
  const [before, calls] = [subject.tasks().length, subject.calls().length];
  const result = await subject.run('score', 'labels', ...(flags.length === 0 ? M1 : flags));
  await subject.spend(MINUTE);
  const asked = subject.calls().slice(calls);
  return {
    ...result,
    agents: subject.tasks().length - before,
    asked: asked.filter((call) => /^(issue|api) /.test(call)),
  };
}

const withAnswer = (subject: Subject) => (subject.answerWith(ANSWER), subject);

const PARTS = ['labels', 'concern', 'closing', 'ready'];

const breakLedger = ({ ports: { fs } }: Subject) => {
  fs.makeDirectory(LEDGER, false);
  fs.write(`${LEDGER}/one.json` as AbsolutePath, '{');
};

async function startedResult(subject: Subject, changes: object = {}) {
  const at = timeIn(subject);
  await scored(subject);
  const names = (subject.ports.fs.list(SCORES) ?? []).map(({ name }) => name);
  const file = `${SCORES}/${names.find((name) => name.startsWith('2026-') && name.endsWith('.json'))}` as AbsolutePath;
  const read = subject.ports.fs.read(file);
  const result = JSON.parse(read.kind === 'text' ? read.text : '') as object;
  subject.ports.fs.write(file, JSON.stringify({ ...result, at, results: {}, complete: false, ...changes }));
  return file;
}

function fell(subject: Subject, parts: readonly string[], at: string): void {
  const [earned] = ledgerIn(subject);
  for (const part of parts) {
    const entry = { kind: 'fallen', part, at, version: earned?.version, why: 'w' };
    subject.ports.fs.write(`${LEDGER}/${part}-fell.json` as AbsolutePath, JSON.stringify(entry));
  }
}

describe('success cases', () => {
  it.each([
    ['is still on step 2', 2],
    ['was set to step 1', 1],
  ] as const)('needs one paid score after a reopening that no run saw when the part %s', async (_name, step) => {
    // ARRANGE
    const subject = withAnswer(await closedAndReopened());
    subject.configure({ moving: { step } });
    // ACT
    const actual = await scored(subject);
    // ASSERT
    subject.configure({ moving: { since: await newSince(subject) } });
    const closing = kindsIn(subject, 'closing');
    await triage(subject, 31);
    expect([actual.code, actual.agents, closing]).toEqual([0, 1, ['earned', 'fallen', 'earned']]);
    expect(actual.err).toContain('closing fell back, written down on');
  });

  it('asks the tracker nothing when no part has met its bar with this version', async () => {
    // ARRANGE
    const subject = withAnswer(await closedAndReopened());
    // ACT
    const actual = await scored(subject, '--model', 'm2');
    // ASSERT
    expect([actual.agents, actual.asked]).toEqual([1, []]);
  });
});

describe('failure cases', () => {
  it('starts no agent while a ticket that may have been taken back cannot be read', async () => {
    // ARRANGE
    const subject = withAnswer(await closedAndReopened());
    subject.github.failures.add(EVENTS_OF_30);
    // ACT
    const actual = await scored(subject);
    // ASSERT
    expect([actual.code, actual.agents, kindsIn(subject, 'closing')]).toEqual([2, 0, ['earned']]);
    expect(actual.err).toContain('no agent starts, because nobody can tell whether closing fell back: ticket 30');
  });

  it('starts no agent while the one file that may say that a part met its bar is broken', async () => {
    // ARRANGE
    const subject = withAnswer(world({ ledger: false }));
    breakLedger(subject);
    // ACT
    const actual = await scored(subject);
    // ASSERT
    expect([actual.code, actual.agents]).toEqual([2, 0]);
    expect(actual.err).toContain('standings/one.json is not valid JSON');
  });

  it('starts no agent while a fall cannot be written down', async () => {
    // ARRANGE
    let isFull = false;
    const fs = (own: Subject['ports']['fs']) => ({
      write(path: Parameters<typeof own.write>[0], text: string) {
        if (isFull && path.includes('/standings/')) throw new Error('no space left');
        own.write(path, text);
      },
    });
    const subject = withAnswer(await closedAndReopened(world({ fs })));
    isFull = true;
    // ACT
    const actual = await scored(subject);
    // ASSERT
    expect([actual.code, actual.agents]).toEqual([2, 0]);
    expect(actual.err).toContain('which cannot be written down: no space left');
  });
});

describe('edge cases', () => {
  it.each([
    ['has --only', [...M1, '--only', '1'], undefined],
    ['names a model that somebody else chooses', ['--model', 'gpt'], undefined],
    ['is for the bar of no part', M1, withBars(Object.fromEntries(PARTS.map((part) => [part, { score: 'checks' }])))],
  ] as const)('looks for no fall before a run that %s', async (_name, flags, tweak) => {
    // ARRANGE
    const subject = withAnswer(world({ ledger: false, ...(tweak && { tweak }) }));
    breakLedger(subject);
    // ACT
    const actual = await scored(subject, ...flags);
    // ASSERT
    expect([actual.code === 2, actual.agents]).toEqual([false, 1]);
  });

  it('looks for no fall before it continues a result with only some cases', async () => {
    // ARRANGE
    const subject = withAnswer(world());
    const file = await startedResult(subject, { notSelected: ['2'] });
    breakLedger(subject);
    // ACT
    const actual = await scored(subject, '--continue', file);
    // ASSERT
    expect(actual.agents).toBe(1);
  });

  it.each([
    ['no agent when every part fell back after the start of the result', PARTS, { later: MINUTE, agents: 0 }],
    ['an agent when one part did not fall back', ['closing'], { later: MINUTE, agents: 1 }],
    ['an agent when every part fell back before the start of the result', PARTS, { later: -MINUTE, agents: 1 }],
  ])('starts with --continue %s', async (_name, parts, { later, agents }) => {
    // ARRANGE
    const subject = withAnswer(world());
    const start = Date.parse(timeIn(subject));
    const file = await startedResult(subject);
    fell(subject, parts, new Date(start + later).toISOString());
    // ACT
    const actual = await scored(subject, '--continue', file);
    // ASSERT
    expect([actual.agents, actual.err.includes('cannot continue: ')]).toEqual([agents, agents === 0]);
  });

  it('scores a part again that needs no new proof, and lets its first proof stand', async () => {
    // ARRANGE
    const subject = world();
    await triage(subject, 30);
    // ACT
    const actual = await scored(withAnswer(subject));
    // ASSERT
    expect([actual.code, actual.agents, kindsIn(subject, 'closing')]).toEqual([0, 1, ['earned']]);
  });

  it('enters no part on an older stored score while it looks, because what was overruled since would count', async () => {
    // ARRANGE
    const subject = withAnswer(world({ ledger: false, moving: { step: 1 } }));
    const asked = timeIn(subject);
    // ACT
    await scored(subject);
    // ASSERT
    const closing = ledgerIn(subject).filter(({ part }) => part === 'closing');
    const froms = closing.map((entry) => entry.kind === 'earned' && entry.proof.from >= asked);
    expect(froms).toEqual([true]);
  });

  it('finds a fall under another bar before it pays for the score of the bar of today', async () => {
    // ARRANGE
    const subject = withAnswer(await closedAndReopened());
    const tweak = withBars({ closing: { score: 'labels', keeps: { of: 5, least: 5 } } });
    subject.configure({ tweak });
    // ACT
    await scored(subject);
    // ASSERT
    subject.configure({ tweak, moving: { since: await newSince(subject) } });
    const closing = kindsIn(subject, 'closing');
    await subject.run('summary', ...M1);
    expect([closing, kindsIn(subject, 'closing')]).toEqual(Array(2).fill(['earned', 'fallen', 'earned']));
  });
});
