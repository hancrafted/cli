import { describe, expect, it } from 'vitest';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import { summaryOf, triage, withBars, world } from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const LABELS = ['bug', 'domain:markdown'];

const onStep = (labelsStep: 1 | 2, more: WorldChanges = {}): WorldChanges => ({
  moving: { step: 1 },
  labelsStep,
  ...more,
});

const ROW: WorldChanges = { tweak: withBars({ labels: { confirmed: 2 } }) };

const mark = (set: readonly string[], removed: readonly string[] = []): string =>
  `<!-- hancrafted skill triage-ticket ${JSON.stringify({ set, removed })} -->\nLabels`;

function bySkill({ github }: Subject, number: number, author = 'maintainer'): void {
  for (const add of LABELS) github.relabel(number, { add });
  const ticket = github.tickets.get(number);
  if (ticket) github.say(ticket, author, mark(LABELS));
}

function byHand({ github }: Subject, number: number): void {
  for (const add of LABELS) github.relabel(number, { add });
}

const leftWaiting = ({ github }: Subject, number: number): void => github.relabel(number, { remove: 'needs-triage' });

async function decided(
  changes: WorldChanges,
  numbers: readonly number[],
  act: (subject: Subject, number: number) => void,
) {
  const subject = world(changes);
  for (const number of numbers) {
    await triage(subject, number, ...M1);
    act(subject, number);
    await subject.spend(5000);
  }
  return subject;
}

const TWO = [20, 21];

const ACTS_ON_A_ROW: readonly [string, (subject: Subject, number: number) => void, number][] = [
  ['meets the bar with labels that a person set', byHand, 2],
  ['does not meet the bar with labels that the skill set', bySkill, 0],
];

const KEEPS: WorldChanges = { tweak: withBars({ labels: { score: 'labels', keeps: { of: 2, least: 1 } } }) };

const only =
  (mark: string | undefined) =>
  ({ github }: Subject, number: number): void => {
    github.relabel(number, { add: 'bug' });
    const ticket = github.tickets.get(number);
    if (ticket && mark !== undefined) github.say(ticket, 'maintainer', mark);
  };

const overruled = ({ github }: Subject, number: number): void => github.relabel(number, { add: 'feature' });

async function typeOnStepTwo(subject: Subject) {
  subject.configure(onStep(2, KEEPS));
  const { parts } = await summaryOf(subject, ...M1);
  const type = parts.labels?.overruled.find(({ field }) => field === 'type');
  return { overruled: type?.overruled, of: type?.of, fallen: parts.labels?.fallen?.why };
}

const ONE_LABEL_OF_TWO: readonly [string, (subject: Subject, number: number) => void, number][] = [
  ['counts the field that a person labelled while the other is open', only(undefined), 2],
  ['counts no field that the skill labelled while the other is open', only(mark(['bug'])), 0],
  ['counts no field on a ticket whose mark nobody can read', only('<!-- hancrafted skill triage-ticket'), 0],
];

const NO_KEEPS: WorldChanges = { tweak: withBars({ labels: { score: 'labels' } }) };

async function removedAndSetAgain(author: string) {
  const subject = await decided(onStep(2, NO_KEEPS), [20], ({ github }, number) => {
    github.relabel(number, { remove: 'bug' });
    const ticket = github.tickets.get(number);
    if (ticket) github.say(ticket, author, mark([], ['bug']));
  });
  await triage(subject, 20, ...M1);
  return subject;
}

describe('success cases', () => {
  it('keeps acting after triage set a label again that the skill had removed', async () => {
    // ARRANGE
    const subject = await removedAndSetAgain('maintainer');
    // ACT
    await triage(subject, 21, ...M1);
    // ASSERT
    expect(subject.github.writes.filter((write) => write.startsWith('label'))).toEqual([
      'label 20 bug,domain:markdown',
      'label 20 bug',
      'label 21 bug,domain:markdown',
    ]);
  });

  it.each(ONE_LABEL_OF_TWO)('%s', async (_name, act, expected) => {
    // ARRANGE
    const subject = await decided(onStep(1, KEEPS), TWO, act);
    // ACT
    const actual = await typeOnStepTwo(subject);
    // ASSERT
    expect(actual).toEqual({ overruled: 0, of: expected, fallen: undefined });
  });

  it.each(ACTS_ON_A_ROW)('%s', async (_name, act, expected) => {
    // ARRANGE
    const subject = await decided(onStep(1, ROW), TWO, act);
    // ACT
    const { parts } = await summaryOf(subject, ...M1);
    // ASSERT
    expect([parts.labels?.confirmed, parts.labels?.earned !== null]).toEqual([expected, expected === 2]);
  });
});

describe('failure cases', () => {
  it('still falls back when the skill labelled newer tickets than those that a person overruled', async () => {
    // ARRANGE
    const act = (subject: Subject, number: number) =>
      (TWO.includes(number) ? overruled : only(mark(['bug'])))(subject, number);
    const subject = await decided(onStep(1, KEEPS), [...TWO, 22, 23], act);
    // ACT
    const actual = await typeOnStepTwo(subject);
    // ASSERT
    expect(actual).toMatchObject({ overruled: 2, of: 2 });
    expect(actual.fallen).toContain('type: 2 of the last 2 decisions were overruled');
  });

  it('falls back after triage set a label again when only a stranger says that the skill had removed it', async () => {
    // ARRANGE
    const subject = await removedAndSetAgain('octocat');
    // ACT
    const actual = await triage(subject, 21, ...M1);
    // ASSERT
    expect(actual.out).toContain('a decision on ticket 20 was overruled');
    expect(subject.github.tickets.get(21)?.labels).toEqual(['needs-triage']);
  });

  it('lets no mark of a stranger hide that a person overruled a decision', async () => {
    // ARRANGE
    const forged = (subject: Subject, number: number) => {
      const ticket = subject.github.tickets.get(number);
      subject.github.relabel(number, { remove: 'bug' });
      if (ticket) subject.github.say(ticket, 'octocat', mark([], ['bug']));
    };
    const subject = await decided(onStep(2), TWO, forged);
    // ACT
    const { parts } = await summaryOf(subject, ...M1);
    // ASSERT
    expect(parts.labels?.overruled.find(({ field }) => field === 'type')).toMatchObject({ overruled: 2, of: 2 });
  });
});

const readingsOf = async (subject: Subject, ...argv: string[]): Promise<number> => {
  const before = subject.calls().length;
  await subject.run(...argv);
  const after = subject.calls().slice(before);
  return after.filter((call) => TWO.some((number) => call.startsWith(`issue view ${number} `))).length;
};

describe('edge cases', () => {
  it('reads the comments of a decided ticket once, and not again before the ticket changes', async () => {
    // ARRANGE
    const subject = await decided(onStep(2), TWO, leftWaiting);
    subject.github.relabel(subject.github.add(30).number, { add: 'performance' });
    await subject.spend(5000);
    const run = ['triage', '30', '--write', ...M1];
    // ACT
    const actual = [await readingsOf(subject, ...run), await readingsOf(subject, ...run)];
    // ASSERT
    expect(actual).toEqual([2, 0]);
  });
});
