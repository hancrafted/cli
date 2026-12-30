import { describe, expect, it } from 'vitest';
import type { BarConfig } from '../config/config.types.ts';
import { evidenceAnswer } from '../fixtures/evidence-fixtures.pure.ts';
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

const KEEPS_ALL: BarConfig = { score: 'labels', keeps: { of: 40, least: 40 } };

const labelsOn = ({ github }: Subject, number: number) => github.tickets.get(number)?.labels;

async function provenAnew(subject: Subject) {
  measure(subject, 'newer', { at: timeIn(subject) });
  const tweak = withBars({ labels: KEEPS_ALL });
  subject.configure({ tweak, labelsStep: 2 });
  await subject.run('summary', '--model', 'm1');
  subject.configure({ tweak, labelsStep: 2, labelsSince: await newSince(subject) });
}

async function provenAfterARemoval(removed: string, answerNext?: unknown) {
  const subject = world({ moving: { step: 1 }, evidence: unsolved });
  await triage(subject, 30);
  subject.github.relabel(30, { remove: removed });
  await subject.spend(MINUTE);
  if (answerNext !== undefined) {
    subject.answerWith(answerNext);
    await triage(subject, 30);
    subject.answerWith(evidenceAnswer());
  }
  await provenAnew(subject);
  return subject;
}

const withoutADomain = () => {
  const answer = evidenceAnswer();
  const domain = answer.fields.domain.map((choice) => ({ ...choice, value: 'none' }));
  return { ...answer, fields: { ...answer.fields, domain } };
};

describe('success cases', () => {
  it('keeps acting on a newer score after triage set the label again that a person had removed before', async () => {
    // ARRANGE
    const subject = await provenAfterARemoval('bug');
    await triage(subject, 30);
    // ACT
    await triage(subject, 31);
    // ASSERT
    expect(labelsOn(subject, 30)).toContain('bug');
    expect(labelsOn(subject, 31)).toContain('bug');
    expect(kindsIn(subject, 'labels')).toEqual(['earned', 'earned']);
  });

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
  it.each([
    ['leaves', (subject: Subject) => subject.github.relabel(30, { remove: 'needs-triage' })],
    ['is closed', (subject: Subject) => subject.github.shut(30, 'completed')],
  ])('falls back when a ticket %s after the newer score with a label that no decision proposed', async (_how, act) => {
    // ARRANGE
    const subject = await provenAfterARemoval('domain:markdown', withoutADomain());
    await triage(subject, 30);
    act(subject);
    await subject.spend(MINUTE);
    // ACT
    const actual = await triage(subject, 31);
    // ASSERT
    expect(actual.out).toContain('domain: 1 of the last 1 decisions were overruled');
  });

  it('falls back when a decision after the newer score is wrong beside a label that a person set before it', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 1, moving: { step: 1 }, evidence: unsolved });
    subject.github.relabel(30, { add: 'domain:slots' });
    await subject.spend(MINUTE);
    await provenAnew(subject);
    await triage(subject, 30);
    // ACT
    const actual = await triage(subject, 31);
    // ASSERT
    expect(labelsOn(subject, 30)).toEqual(['needs-triage', 'domain:slots', 'bug']);
    expect(actual.out).toContain('domain: 1 of the last 1 decisions were overruled');
    expect(labelsOn(subject, 31)).toEqual(['needs-triage']);
  });

  it('falls back when a person sets a label after the newer score that triage had set before it', async () => {
    // ARRANGE
    const subject = await provenAfterARemoval('domain:markdown', withoutADomain());
    subject.github.relabel(30, { add: 'domain:markdown' });
    subject.github.relabel(30, { remove: 'needs-triage' });
    await subject.spend(MINUTE);
    // ACT
    const actual = await triage(subject, 31);
    // ASSERT
    expect(actual.out).toContain('domain: 1 of the last 1 decisions were overruled');
    expect(labelsOn(subject, 31)).toEqual(['needs-triage']);
  });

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
