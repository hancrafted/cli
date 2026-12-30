import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { BarConfig } from '../config/config.types.ts';
import { LEDGER, RECORDS, SCORES } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import {
  agreed,
  HOUR,
  isClosed,
  kindsIn,
  ledgerIn,
  measure,
  newSince,
  summaryOf,
  timeIn,
  triage,
  unsolved,
  withBars,
  world,
} from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const M1 = ['--model', 'm1'];

const ROW: BarConfig = { confirmed: 2 };

const labelsOn = (subject: Subject, number: number) => subject.github.tickets.get(number)?.labels ?? [];

const ready = (subject: Subject, number: number) =>
  subject.github.relabel(number, { add: 'ready-for-agent', remove: 'needs-triage' });

async function switchedOnByRow(part: 'closing' | 'ready', changes: WorldChanges = {}) {
  const tweak = withBars({ [part]: ROW });
  const evidence = part === 'ready' ? { evidence: unsolved } : {};
  const subject = world({ moving: { step: 1 }, tweak, ...evidence, ...changes });
  for (const number of [20, 21]) {
    await triage(subject, number, ...M1);
    if (part === 'ready') ready(subject, number);
    else subject.github.shut(number, 'completed');
    await subject.spend(5000);
  }
  await subject.run('summary', ...M1);
  subject.configure({ moving: { step: 2, since: await newSince(subject) }, tweak });
  return subject;
}

async function relabelledFive(changes: WorldChanges = {}) {
  const subject = world({ moving: { step: 1 }, evidence: unsolved, ...changes });
  for (const number of [20, 21, 22, 23, 24]) await triage(subject, number);
  for (const number of [20, 21, 22, 23, 24]) subject.github.relabel(number, { add: 'feature', remove: 'bug' });
  return subject;
}

const actsOnLabels = async (subject: Subject, number: number) => {
  await triage(subject, number);
  return labelsOn(subject, number).includes('bug');
};

describe('success cases', () => {
  it('writes down once that a bar is met, with the proof, and the summary says when', async () => {
    // ARRANGE
    const subject = world({ ledger: false });
    // ACT
    await triage(subject, 12);
    await triage(subject, 13);
    const { parts } = await summaryOf(subject);
    // ASSERT
    const [entry, ...more] = ledgerIn(subject).filter(({ part }) => part === 'closing');
    expect(more).toEqual([]);
    expect(entry).toMatchObject({
      ...{ kind: 'earned', at: parts.closing?.earned, version: { agent: 'copilot', model: 'm1', effort: null } },
      proof: { from: '2026-11-01T00:00:00Z', score: { progress: 'type 1 of 1, needs 1' } },
    });
  });

  it('acts on after a confirmed ready ticket was built and closed', async () => {
    // ARRANGE
    const subject = await switchedOnByRow('ready');
    subject.github.shut(20, 'completed');
    subject.github.merge(21, 90, { closes: true });
    // ACT
    const { parts } = await summaryOf(subject, ...M1);
    await triage(subject, 30, ...M1);
    // ASSERT
    expect([parts.ready?.now, labelsOn(subject, 30).includes('ready-for-agent')]).toEqual([2, true]);
  });

  it('acts on after an old proposal of before the switch was overruled', async () => {
    // ARRANGE
    const subject = await switchedOnByRow('closing');
    subject.github.reopen(20);
    // ACT
    const actual = await agreed(subject, 30, ...M1);
    // ASSERT
    expect(actual).toEqual([2, 2]);
  });

  it('shows a fall in the summary with the proof that lifts it', async () => {
    // ARRANGE
    const subject = await relabelledFive();
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    const why = 'type: 5 of the last 5 decisions were overruled since 2026-11-02T00:00:00Z, more than 4';
    expect(actual.out).toContain(`: ${why}. It needs a label score that starts after that and meets its bar,`);
    expect(actual.out).toMatch(new RegExp(`\\n {2}last fall: \\S+Z, ${why}\\n`));
  });

  it('says that the label score sends one skill where triage sends two', async () => {
    // ARRANGE
    const line = 'the label score sends the triage skill alone; triage sends the evidence prompt with it';
    const subjects = [world(), world({ evidence: undefined, moving: undefined })];
    // ACT
    const actual = await Promise.all(subjects.map((subject) => subject.run('summary', ...M1)));
    // ASSERT
    expect(actual.map(({ code, out }) => [code, out.includes(line)])).toEqual([
      [0, true],
      [0, false],
    ]);
  });
});

describe('failure cases', () => {
  it('does not lift the labels by a new since alone, and lifts them by a new score and a new since', async () => {
    // ARRANGE
    const subject = await relabelledFive();
    const steps = [await actsOnLabels(subject, 30)];
    subject.configure({ labelsSince: await newSince(subject) });
    // ACT
    steps.push(await actsOnLabels(subject, 31));
    measure(subject, 'again', { at: timeIn(subject) });
    steps.push(await actsOnLabels(subject, 32));
    subject.configure({ labelsSince: await newSince(subject) });
    steps.push(await actsOnLabels(subject, 33));
    // ASSERT
    expect(steps).toEqual([false, false, false, true]);
  });

  it('is not lifted by one label that is given back once the fall is written down', async () => {
    // ARRANGE
    const subject = await relabelledFive();
    const steps = [await actsOnLabels(subject, 30)];
    subject.github.relabel(20, { add: 'bug', remove: 'feature' });
    // ACT
    steps.push(await actsOnLabels(subject, 31));
    // ASSERT
    expect([steps, kindsIn(subject, 'labels')]).toEqual([
      [false, false],
      ['earned', 'fallen'],
    ]);
  });

  it('is not switched on by a row that became full after since', async () => {
    // ARRANGE
    const tweak = withBars({ closing: ROW });
    const subject = world({ moving: { step: 1 }, tweak });
    for (const number of [20, 21]) await triage(subject, number, ...M1);
    subject.configure({ moving: { step: 2, since: await newSince(subject) }, tweak });
    for (const number of [20, 21]) subject.github.shut(number, 'completed');
    await subject.spend(HOUR);
    // ACT
    const actual = await agreed(subject, 30, ...M1);
    // ASSERT
    const { parts } = await summaryOf(subject, ...M1);
    expect(actual).toEqual([1, 1]);
    expect(parts.closing?.why).toEqual([expect.stringMatching(/^its bar was seen as met only on .*set a new since$/)]);
  });

  it('is not switched on by a score that started before since and ended after it', async () => {
    // ARRANGE
    const since = '2026-12-30T10:00:00Z';
    const subject = world({ measured: { model: 'm2' }, moving: { since } });
    await subject.spend(HOUR);
    measure(subject, 'late', { at: '2026-12-30T09:59:00Z' });
    // ACT
    const actual = await agreed(subject, 12, ...M1);
    // ASSERT
    expect(actual).toEqual([1, 1]);
  });

  it('is not switched on by a correction of today that turns an old miss into a hit', async () => {
    // ARRANGE
    const subject = world({ measured: { model: 'm2' } });
    measure(subject, 'missed', { right: false });
    const before = await agreed(subject, 12, ...M1);
    const given = {
      case: '1',
      field: 'type',
      expected: { must: ['feature'], may: ['feature'] },
      reason: 'r',
      by: 'han',
    };
    const file = '/project/evals/issue/labels/corrections.json' as AbsolutePath;
    subject.ports.fs.write(file, JSON.stringify([given]));
    // ACT
    const actual = await agreed(subject, 13, ...M1);
    // ASSERT
    expect([before, actual, kindsIn(subject, 'closing')]).toEqual([
      [1, 1],
      [1, 1],
      ['earned', 'earned'],
    ]);
  });

  it('falls by a newer score that misses the bar', async () => {
    // ARRANGE
    const subject = world();
    measure(subject, 'newer', { at: '2026-12-20T00:00:00Z', right: false });
    // ACT
    const actual = await agreed(subject, 12);
    // ASSERT
    expect([actual, kindsIn(subject, 'closing')]).toEqual([
      [1, 1],
      ['earned', 'fallen'],
    ]);
  });

  it('counts the score that missed when two of one moment differ', async () => {
    // ARRANGE
    const subject = world();
    measure(subject, 'a', { right: false });
    // ACT
    const actual = await agreed(subject, 12);
    // ASSERT
    expect(actual).toEqual([1, 1]);
  });

  it('does not act when the fall cannot be written down, and writes it down in the next run', async () => {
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
    await triage(subject, 12);
    subject.github.reopen(12);
    isStopped = true;
    // ACT
    const stopped = await triage(subject, 13);
    isStopped = false;
    await triage(subject, 14);
    // ASSERT
    expect(stopped.out).toContain('it no longer holds (ticket 12, which triage moved to done, was reopened)');
    expect(stopped.out).toContain('which cannot be written down: no space left');
    expect([13, 14].map((number) => isClosed(subject, number))).toEqual([false, false]);
    expect(kindsIn(subject, 'closing')).toEqual(['earned', 'fallen']);
  });

  it('does not act when it cannot write down that the bar is met, and says so for a part on step 1 too', async () => {
    // ARRANGE
    const subject = world({
      ...{ ledger: false, moving: { step: 1 }, evidence: unsolved },
      fs: (fs) => ({
        write(path, text) {
          if (path.startsWith(LEDGER)) throw new Error('no space left');
          fs.write(path, text);
        },
      }),
    });
    // ACT
    const actual = await actsOnLabels(subject, 12);
    // ASSERT
    const { parts } = await summaryOf(subject);
    const why = 'its bar is met, which cannot be written down: no space left';
    expect([actual, parts.closing?.why, parts.labels?.why]).toEqual([false, [why], [why]]);
  });

  it('counts as step 1 without its ledger, also when the bar is met again', async () => {
    // ARRANGE
    const subject = world();
    for (const { name } of subject.ports.fs.list(LEDGER) ?? [])
      subject.ports.fs.remove(`${LEDGER}/${name}` as AbsolutePath);
    // ACT
    const actual = [await agreed(subject, 12), await agreed(subject, 13)];
    // ASSERT
    expect(actual).toEqual([
      [1, 1],
      [1, 1],
    ]);
  });

  it('counts every part as step 1 for a broken entry in the ledger, and names the file', async () => {
    // ARRANGE
    const subject = world();
    subject.ports.fs.write(`${LEDGER}/half.json` as AbsolutePath, '{"kind":"ear');
    // ACT
    const actual = await agreed(subject, 12);
    // ASSERT
    const { held } = await summaryOf(subject);
    const { out } = await subject.run('summary');
    expect(out.split('\n')[0]).toBe(`Unreadable record ${LEDGER}/half.json: is not valid JSON`);
    const file = `${LEDGER}/half.json is not valid JSON; repair or remove it`;
    expect(actual).toEqual([1, 1]);
    expect(held).toEqual(['labels', 'closing', 'ready'].map((part) => expect.stringContaining(`${part} `) as string));
    expect(held.every((each) => each.endsWith(file))).toBe(true);
  });

  it('names a record that cannot be read in the first line of the summary', async () => {
    // ARRANGE
    const subject = world();
    await triage(subject, 12);
    subject.ports.fs.write(`${RECORDS}/zz.json` as AbsolutePath, '{');
    // ACT
    const actual = await subject.run('summary', ...M1);
    // ASSERT
    expect(actual.out.split('\n').slice(0, 2)).toEqual([
      `Unreadable record ${RECORDS}/zz.json: is not valid JSON`,
      'No part acts by itself until each of them is repaired or removed.',
    ]);
  });
});

describe('edge cases', () => {
  it('needs a new since after a change of the bar, and nothing when only the order of its keys changed', async () => {
    // ARRANGE
    const keeps = { of: 40, least: 36 };
    const steps: unknown[] = [];
    // ACT
    for (const bar of [
      { keeps: { least: 36, of: 40 }, score: 'labels' },
      { score: 'labels', keeps: { ...keeps, least: 35 } },
    ] as const) {
      const subject = world({ evidence: unsolved });
      subject.configure({ tweak: withBars({ labels: bar }) });
      steps.push(await actsOnLabels(subject, 12));
    }
    // ASSERT
    expect(steps).toEqual([true, false]);
  });

  it('acts again when the step goes back to 2 with the old since and nothing fell', async () => {
    // ARRANGE
    const subject = world();
    subject.configure({ moving: { step: 1 } });
    const off = await agreed(subject, 12);
    subject.configure({ moving: {} });
    // ACT
    const actual = await agreed(subject, 13);
    // ASSERT
    expect([off, actual]).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('needs a new since after a change of the evidence prompt', async () => {
    // ARRANGE
    const subject = world();
    const { assets } = subject.ports;
    const text = assets.text.bind(assets);
    assets.text = (id) => (id.includes('evidence') ? '# Another evidence prompt' : text(id));
    // ACT
    const actual = await agreed(subject, 12);
    // ASSERT
    expect(actual).toEqual([1, 1]);
  });

  it('fills a row again only with tickets of after the fall', async () => {
    // ARRANGE
    const subject = await switchedOnByRow('closing');
    await triage(subject, 30, ...M1);
    subject.github.reopen(30);
    await triage(subject, 31, ...M1);
    subject.github.shut(31, 'completed');
    // ACT
    const { parts } = await summaryOf(subject, ...M1);
    // ASSERT
    expect(parts.closing).toMatchObject({ now: 1, confirmed: 1, earned: null });
  });

  it('takes no label that a person gave before the fall of a field part as new proof', async () => {
    // ARRANGE
    const concern = { concern: { confirmed: 1 } };
    const tweak =
      (step: 1 | 2, since: string): NonNullable<WorldChanges['tweak']> =>
      (document) => {
        const changed = withBars(concern)(document) as typeof document;
        const part = { ...changed.parts.concern, step, ...(step === 2 ? { since } : {}) };
        return { ...changed, parts: { ...changed.parts, concern: part } };
      };
    const subject = world({ ...{ labelsStep: 1, moving: { step: 1 }, evidence: unsolved }, tweak: tweak(1, '') });
    for (const number of [20, 21]) await triage(subject, number, ...M1);
    subject.github.relabel(20, { add: 'performance' });
    await subject.run('summary', ...M1);
    subject.configure({ tweak: tweak(2, await newSince(subject)) });
    await triage(subject, 30, ...M1);
    subject.github.relabel(30, { remove: 'performance' });
    await subject.run('summary', ...M1);
    await subject.spend(HOUR);
    await triage(subject, 20, ...M1);
    // ACT
    const old = await summaryOf(subject, ...M1);
    subject.github.relabel(21, { add: 'performance' });
    const fresh = await summaryOf(subject, ...M1);
    // ASSERT
    expect(kindsIn(subject, 'concern')).toEqual(['earned', 'fallen', 'earned']);
    expect([old, fresh].map(({ parts }) => parts.concern?.confirmed)).toEqual([0, 1]);
  });

  it('names a broken score file also for a part on step 1', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 1, moving: { step: 1 } });
    subject.ports.fs.write(`${SCORES}/half.json` as AbsolutePath, '{"at":"2026');
    // ACT
    const actual = await subject.run('summary', ...M1);
    // ASSERT
    expect(actual.out).toContain(`  note: the label score ${SCORES}/half.json cannot be read`);
  });

  it('counts a part that is switched on as step 1 without the tracker', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    const { parts } = await summaryOf(subject, ...M1, '--offline');
    // ASSERT
    expect([parts.closing?.now, parts.closing?.why]).toEqual([1, ['the tracker was not read']]);
  });

  it('shows the overrulings of a part that fell, and the row of no unknown model', async () => {
    // ARRANGE
    const tweak = withBars({ closing: ROW });
    const subject = await relabelledFive({ tweak });
    await subject.run('summary', ...M1);
    await subject.run('triage', '20', '--model', 'auto');
    // ACT
    const actual = [await summaryOf(subject, ...M1), await summaryOf(subject, '--model', 'auto')];
    // ASSERT
    expect(actual[0]?.parts.labels?.overruled[0]).toEqual({ field: 'type', overruled: 5, of: 5, allowed: 4 });
    expect(actual.map(({ parts }) => parts.closing?.confirmed)).toEqual([0, 'unknown']);
  });

  it('leaves the labels alone when a ticket of a part on step 1 cannot be read', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 }, evidence: unsolved, tweak: withBars({ closing: ROW }) });
    await triage(subject, 20, ...M1);
    subject.github.relabel(20, { add: 'performance' });
    subject.github.failures.add('api repos/octocat/tools/issues/20/events');
    // ACT
    const { parts, held } = await summaryOf(subject, ...M1);
    // ASSERT
    expect([parts.labels?.now, held]).toEqual([2, []]);
  });
});
