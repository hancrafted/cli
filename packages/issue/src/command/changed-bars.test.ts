import { describe, expect, it } from 'vitest';
import type { BarConfig } from '../config/config.types.ts';
import {
  isClosed,
  kindsIn,
  measure,
  newSince,
  OTHER_SET,
  summaryOf,
  timeIn,
  triage,
  unsolved,
  useSet,
  withBars,
  world,
} from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const SCORE: BarConfig = { score: 'labels' };

const OTHER_BAR: BarConfig = { score: 'labels', keeps: { of: 5, least: 5 } };

const MINUTE = 60_000;

interface Change {
  readonly bar?: BarConfig;
  readonly set?: string;
}

async function changeTo(subject: Subject, { bar = SCORE, set }: Change) {
  if (set !== undefined) useSet(subject, set);
  subject.configure({ tweak: withBars({ closing: bar }) });
  await subject.run('summary', '--model', 'm1');
  subject.configure({ tweak: withBars({ closing: bar }), moving: { since: await newSince(subject) } });
}

async function closedAndReopened(set?: string) {
  const subject = world();
  if (set !== undefined) measure(subject, 'other-set', { at: timeIn(subject), set });
  await subject.spend(MINUTE);
  await triage(subject, 30);
  subject.github.reopen(30);
  await subject.spend(MINUTE);
  return subject;
}

const CHANGES: readonly (readonly [string, Change])[] = [
  ['the bar', { bar: OTHER_BAR }],
  ['the set of the score', { set: OTHER_SET }],
  ['the bar and the set', { bar: OTHER_BAR, set: OTHER_SET }],
];

const STRICT: BarConfig = { score: 'labels', keeps: { of: 1, least: 1 } };

const LOOSE: BarConfig = { score: 'labels', keeps: { of: 2, least: 1 } };

async function relabelledUnderAnotherBar(isScoreNewer: boolean) {
  const subject = world({ moving: { step: 1 }, evidence: unsolved, tweak: withBars({ labels: LOOSE }) });
  await triage(subject, 30);
  if (!isScoreNewer) measure(subject, 'newer', { at: timeIn(subject) });
  await subject.spend(MINUTE);
  subject.github.relabel(30, { add: 'feature', remove: 'bug' });
  await subject.spend(MINUTE);
  if (isScoreNewer) measure(subject, 'newer', { at: timeIn(subject) });
  const tweak = withBars({ labels: STRICT });
  subject.configure({ tweak });
  await subject.run('summary', '--model', 'm1');
  subject.configure({ tweak, labelsSince: await newSince(subject) });
  return subject;
}

describe('success cases', () => {
  it.each(CHANGES)('acts on after a change of %s when nothing was overruled', async (_what, change) => {
    // ARRANGE
    const subject = world();
    measure(subject, 'other', { at: timeIn(subject), set: change.set });
    await subject.spend(MINUTE);
    await triage(subject, 30);
    await changeTo(subject, change);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([true, ['earned', 'earned']]);
  });

  it.each(CHANGES)('acts after a change of %s when the score is newer than the reopening', async (_what, change) => {
    // ARRANGE
    const subject = await closedAndReopened();
    measure(subject, 'newer', { at: timeIn(subject), set: change.set });
    await changeTo(subject, change);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([true, ['earned', 'earned']]);
  });
});

describe('failure cases', () => {
  it('sets no label on a score that is newer than the decision and older than its overruling', async () => {
    // ARRANGE
    const subject = await relabelledUnderAnotherBar(false);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([subject.github.tickets.get(31)?.labels, kindsIn(subject, 'labels')]).toEqual([
      ['needs-triage'],
      ['earned', 'fallen'],
    ]);
  });

  it.each(CHANGES)('does not act after a change of %s on a score older than the reopening', async (_what, change) => {
    // ARRANGE
    const subject = await closedAndReopened(change.set);
    await changeTo(subject, change);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('does not act after two changes of the bar when no run saw the reopening', async () => {
    // ARRANGE
    const subject = await closedAndReopened();
    await changeTo(subject, { bar: OTHER_BAR });
    await changeTo(subject, { bar: SCORE });
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('does not act when the reopened ticket could be read only after the new bar was met', async () => {
    // ARRANGE
    const subject = await closedAndReopened();
    subject.github.failures.add('api repos/octocat/tools/issues/30/events');
    await changeTo(subject, { bar: OTHER_BAR });
    subject.github.failures.clear();
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect([isClosed(subject, 31), kindsIn(subject, 'closing').at(-1)]).toEqual([false, 'fallen']);
  });
});

describe('edge cases', () => {
  it('sets labels again on a score that is newer than the overruling, and asks when the label was changed', async () => {
    // ARRANGE
    const subject = await relabelledUnderAnotherBar(true);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect(subject.github.tickets.get(31)?.labels).toContain('bug');
    expect(kindsIn(subject, 'labels')).toEqual(['earned', 'earned']);
  });

  it('acts again once the new bar is met after the fall and since is new', async () => {
    // ARRANGE
    const subject = await closedAndReopened();
    await changeTo(subject, { bar: OTHER_BAR });
    measure(subject, 'newer', { at: timeIn(subject) });
    await changeTo(subject, { bar: OTHER_BAR });
    // ACT
    await triage(subject, 31);
    // ASSERT
    const { parts } = await summaryOf(subject, '--model', 'm1');
    expect([isClosed(subject, 31), parts.closing?.now]).toEqual([true, 2]);
  });
});
