import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { BarConfig } from '../config/config.types.ts';
import { LEDGER } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import {
  isClosed,
  kindsIn,
  measure,
  newSince,
  timeIn,
  triage,
  unsolved,
  withBars,
  world,
} from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const MINUTE = 60_000;

const KEPT: BarConfig = { score: 'labels', keeps: { of: 5, least: 4 } };

const BOTH: BarConfig = { score: 'labels', confirmed: 2 };

const NOTHING_YET: WorldChanges = { measured: { model: 'm9' }, ledger: false, labelsStep: 1, moving: { step: 1 } };

const BROKEN = `${LEDGER}/broken.json` as AbsolutePath;

interface Late {
  readonly before: (subject: Subject) => void;
  readonly after: (subject: Subject) => void;
  readonly changes?: WorldChanges;
}

const withoutBar: NonNullable<WorldChanges['tweak']> = ({ parts, ...document }) => ({
  ...document,
  parts: { ...parts, labels: { ...parts.labels, bar: undefined } },
});

function fullDisk(): Late {
  let isFull = false;
  return {
    before: () => void (isFull = true),
    after: () => void (isFull = false),
    changes: {
      fs: (fs) => ({
        write(path, text) {
          if (isFull && path.startsWith(LEDGER)) throw new Error('no space left');
          fs.write(path, text);
        },
      }),
    },
  };
}

const barThatCameLater = (): Late => ({
  before: () => undefined,
  after: () => undefined,
  changes: { tweak: withoutBar },
});

const brokenLedger = (): Late => ({
  before: ({ ports: { fs } }) => {
    fs.makeDirectory(LEDGER, false);
    fs.write(BROKEN, '{"kind":"ear');
  },
  after: ({ ports: { fs } }) => {
    fs.remove(BROKEN);
  },
});

const LATE: readonly (readonly [string, () => Late])[] = [
  ['the disk was full', fullDisk],
  ['the bar came into the config later', barThatCameLater],
  ['a file of the ledger could not be read', brokenLedger],
];

const tweak = withBars({ labels: KEPT });

async function scoredWithoutEntry({ before, changes }: Late) {
  const subject = world({ ...NOTHING_YET, evidence: unsolved, tweak, ...changes });
  measure(subject, 'met', { at: timeIn(subject) });
  before(subject);
  await subject.run('summary', ...M1);
  await subject.spend(MINUTE);
  return subject;
}

async function switchedOn(subject: Subject) {
  subject.configure({ tweak });
  await subject.run('summary', ...M1);
  subject.configure({ tweak, labelsStep: 2, labelsSince: await newSince(subject) });
  await triage(subject, 30, ...M1);
  return subject;
}

const hasLabel = ({ github }: Subject): boolean => github.tickets.get(30)?.labels.includes('bug') === true;

async function decided(subject: Subject, numbers: readonly number[]) {
  for (const number of numbers) await triage(subject, number, ...M1);
}

async function overruled(subject: Subject, numbers: readonly number[]) {
  for (const number of numbers) subject.github.relabel(number, { add: 'feature' });
  await subject.spend(MINUTE);
}

describe('success cases', () => {
  it.each(LATE)('acts when %s and nothing was overruled before the late entry', async (_why, lateNow) => {
    // ARRANGE
    const late = lateNow();
    const subject = await scoredWithoutEntry(late);
    await decided(subject, [20, 21]);
    late.after(subject);
    // ACT
    await switchedOn(subject);
    // ASSERT
    expect([hasLabel(subject), kindsIn(subject, 'labels')]).toEqual([true, ['earned']]);
  });
});

describe('failure cases', () => {
  it.each(LATE)('does not act when %s and too many were overruled before the late entry', async (_why, lateNow) => {
    // ARRANGE
    const late = lateNow();
    const subject = await scoredWithoutEntry(late);
    await decided(subject, [20, 21]);
    await overruled(subject, [20, 21]);
    late.after(subject);
    // ACT
    await switchedOn(subject);
    // ASSERT
    expect([hasLabel(subject), kindsIn(subject, 'labels')]).toEqual([false, ['earned', 'fallen']]);
  });

  it('does not act under the bar of a score when a row met another bar between the score and the overruling', async () => {
    // ARRANGE
    const row = withBars({ labels: { confirmed: 2 } });
    const subject = world({ ...NOTHING_YET, evidence: unsolved, tweak: row });
    measure(subject, 'met', { at: timeIn(subject) });
    await subject.spend(MINUTE);
    await decided(subject, [18, 19]);
    await overruled(subject, [18, 19]);
    await decided(subject, [20, 21]);
    for (const number of [20, 21])
      for (const add of ['bug', 'domain:markdown']) subject.github.relabel(number, { add });
    await subject.spend(MINUTE);
    await subject.run('summary', ...M1);
    const byRow = kindsIn(subject, 'labels');
    // ACT
    await switchedOn(subject);
    // ASSERT
    expect(byRow).toEqual(['earned']);
    expect([hasLabel(subject), kindsIn(subject, 'labels')]).toEqual([false, ['earned', 'earned', 'fallen']]);
  });
});

describe('edge cases', () => {
  it('does not fall by an overruling between the score and the row that a bar needs as well', async () => {
    // ARRANGE
    const both = withBars({ closing: BOTH });
    const subject = world({ ...NOTHING_YET, tweak: both });
    measure(subject, 'met', { at: timeIn(subject) });
    await subject.spend(MINUTE);
    for (const number of [20, 21, 22]) {
      await triage(subject, number, ...M1);
      subject.github.shut(number, number === 20 ? 'not planned' : 'completed');
      await subject.spend(MINUTE);
    }
    await subject.run('summary', ...M1);
    const since = await newSince(subject);
    subject.configure({ tweak: both, labelsStep: 2, labelsSince: since, moving: { step: 2, since } });
    // ACT
    await triage(subject, 30, ...M1);
    // ASSERT
    expect([isClosed(subject, 30), kindsIn(subject, 'closing')]).toEqual([true, ['earned']]);
  });
});
