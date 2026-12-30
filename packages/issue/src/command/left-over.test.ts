import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { INTENTS, RECORDS } from '../fixtures/triage-world.impure.ts';
import { callsOf, HOUR, kindsIn, summaryOf, triage, unsolved, world } from './testing/standing-world.impure.ts';
import type { Subject } from './testing/standing-world.types.ts';

const MOST_CALLS = 60;

const EVENTS = '/data/issue/octocat--tools/events' as AbsolutePath;

const numbersUpTo = (count: number) => Array.from({ length: count }, (_, index) => 1000 + index);

function copyFiles({ ports: { fs } }: Subject, folder: AbsolutePath, numbers: readonly number[]): void {
  for (const { name } of fs.list(folder) ?? []) {
    const read = fs.read(`${folder}/${name}` as AbsolutePath);
    const item = JSON.parse(read.kind === 'text' ? read.text : '{}') as { readonly id: string };
    for (const number of numbers) {
      const copy = { ...item, id: `${item.id}-${number}`, ticket: String(number) };
      fs.write(`${folder}/${number}-${name}` as AbsolutePath, JSON.stringify(copy));
    }
  }
}

async function readyTickets(count: number) {
  const subject = world({ evidence: unsolved });
  const { github } = subject;
  await triage(subject, 1000);
  const { number: _first, ...same } = github.tickets.get(1000) ?? github.add(1000);
  const others = numbersUpTo(count).slice(1);
  for (const folder of [RECORDS, INTENTS]) copyFiles(subject, folder, others);
  for (const number of others) {
    github.add(number, { ...same, labels: [...same.labels], comments: [...same.comments] });
    github.events.set(number, [...(github.events.get(1000) ?? [])]);
  }
  return subject;
}

async function builtTickets(count: number) {
  const subject = await readyTickets(count);
  for (const number of numbersUpTo(count)) subject.github.merge(number, number + 5000, { closes: true });
  await subject.spend(HOUR);
  subject.github.add(12, { updatedAt: new Date(subject.ports.clock.now()).toISOString() });
  return subject;
}

async function beyondTheList(count: number) {
  const subject = await builtTickets(count);
  for (let number = 20_000; number < 23_000; number++) subject.github.add(number, { labels: [] });
  return subject;
}

const isReady = (subject: Subject, number: number): boolean =>
  subject.github.tickets.get(number)?.labels.includes('ready-for-agent') === true;

async function writesUntilReady(subject: Subject, first: number) {
  const all: number[] = [];
  for (let number = first; number < first + 20; number++) {
    subject.github.add(number);
    all.push((await callsOf(subject, 'triage', String(number), '--write')).all);
    await subject.spend(HOUR);
    if (isReady(subject, number)) return { all, isDone: true };
  }
  return { all, isDone: false };
}

describe('success cases', () => {
  it.each([10, 40, 200])('acts again after some runs of at most 60 calls beside %d built tickets', async (count) => {
    // ARRANGE
    const subject = await builtTickets(count);
    // ACT
    const actual = await writesUntilReady(subject, 9000);
    // ASSERT
    expect(actual.isDone).toBe(true);
    expect(Math.max(...actual.all)).toBeLessThanOrEqual(MOST_CALLS);
    expect(kindsIn(subject, 'ready')).toEqual(['earned']);
  });

  it('acts again after some runs beside built tickets that the list does not hold', async () => {
    // ARRANGE
    const subject = await beyondTheList(30);
    // ACT
    const actual = await writesUntilReady(subject, 30_000);
    // ASSERT
    expect(actual.isDone).toBe(true);
    expect(Math.max(...actual.all)).toBeLessThanOrEqual(MOST_CALLS);
  });

  it('asks for the events of no built ticket again, also in a new process', async () => {
    // ARRANGE
    const subject = await builtTickets(10);
    await triage(subject, 9000);
    subject.github.add(9001);
    // ACT
    const actual = await callsOf(subject, 'triage', '9001', '--write');
    // ASSERT
    expect(actual).toMatchObject({ list: 1, graphql: 0 });
  });

  it('reads every changed ticket at once for the summary, with at most eight calls at one time', async () => {
    // ARRANGE
    const subject = await builtTickets(40);
    const running = { now: 0, most: 0 };
    subject.github.before.set('api', async () => {
      running.now += 1;
      running.most = Math.max(running.most, running.now);
      for (let turn = 0; turn < 5; turn++) await Promise.resolve();
      running.now -= 1;
    });
    // ACT
    const { parts } = await summaryOf(subject, '--model', 'm1');
    // ASSERT
    expect([parts.ready?.now, running.most]).toEqual([2, 8]);
  });
});

describe('failure cases', () => {
  it('holds the part and says how many tickets are still to be read', async () => {
    // ARRANGE
    const subject = await builtTickets(40);
    // ACT
    const { out } = await triage(subject, 9000);
    // ASSERT
    expect(isReady(subject, 9000)).toBe(false);
    expect(out).toMatch(
      /ready behaves as on step 1, because \d+ changed tickets are still to be read: one run asks GitHub only so often, and the next run reads on/,
    );
  });

  it('says that the part stays held when the tickets that the list does not hold take every call', async () => {
    // ARRANGE
    const subject = await beyondTheList(60);
    await subject.run('summary', '--model', 'm1');
    // ACT
    const { out } = await triage(subject, 30_000);
    // ASSERT
    expect(isReady(subject, 30_000)).toBe(false);
    expect(out).toMatch(
      /ready behaves as on step 1, because \d+ changed tickets are still to be read, and this run had no call left for one: \d+ tickets are not among the newest 3,000, where the list of GitHub ends, so each costs a call in every run. The part stays held as long as that is so/,
    );
  });

  it('holds no part that needs none of the tickets that are left', async () => {
    // ARRANGE
    const subject = await builtTickets(40);
    // ACT
    const { out } = await triage(subject, 9000);
    // ASSERT
    expect(subject.github.tickets.get(9000)?.labels).toEqual(['needs-triage', 'bug', 'domain:markdown']);
    expect(out).not.toContain('labels behaves as on step 1');
  });

  it('writes a fall down that it found before the calls were used up', async () => {
    // ARRANGE
    const subject = await readyTickets(40);
    subject.github.relabel(1001, { remove: 'ready-for-agent' });
    for (const number of numbersUpTo(40)) if (number !== 1001) subject.github.shut(number, 'completed');
    await subject.spend(HOUR);
    // ACT
    await triage(subject, 9000);
    // ASSERT
    expect(kindsIn(subject, 'ready')).toEqual(['earned', 'fallen']);
  });

  it.each([
    ['is broken', '{"format":1'],
    [
      'has another version of the format',
      '{"format":2,"ticket":"1000","updatedAt":"2026-12-30T10:00:00Z","events":[]}',
    ],
  ])('reads a ticket again whose kept file %s', async (_name, text) => {
    // ARRANGE
    const subject = await builtTickets(1);
    await triage(subject, 9000);
    subject.ports.fs.write(`${EVENTS}/1000.json` as AbsolutePath, text);
    // ACT
    await triage(subject, 9001);
    // ASSERT
    const asked = subject.calls().filter((call) => call.includes('issues/1000/events --paginate'));
    expect([asked.length, isReady(subject, 9001)]).toEqual([3, true]);
  });
});

describe('edge cases', () => {
  it('counts the calls that were made before, such as those for each person who wrote on the ticket', async () => {
    // ARRANGE
    const subject = await builtTickets(40);
    const ticket = subject.github.add(9000);
    for (let index = 0; index < 30; index++) subject.github.say(ticket, `person${index}`, 'me too');
    // ACT
    const actual = await callsOf(subject, 'triage', '9000', '--write');
    // ASSERT
    expect(actual.events).toBeGreaterThan(1);
    expect(actual.all).toBeLessThanOrEqual(MOST_CALLS);
  });

  it('takes the state of a ticket older than 1,000 others from the list', async () => {
    // ARRANGE
    const alone = await builtTickets(3);
    const crowded = await builtTickets(3);
    for (let number = 20_000; number < 21_500; number++) crowded.github.add(number, { labels: [] });
    for (const { github } of [alone, crowded]) github.add(9000);
    const expected = await callsOf(alone, 'triage', '9000', '--write');
    // ACT
    const actual = await callsOf(crowded, 'triage', '9000', '--write');
    // ASSERT
    expect(actual.view).toBe(expected.view);
  });

  it('asks at most 60 times for each ticket of a run over all', async () => {
    // ARRANGE
    const subject = await builtTickets(60);
    const numbers = [9000, 9001, 9002, 9003, 9004];
    for (const number of numbers) subject.github.add(number);
    // ACT
    const actual = await callsOf(subject, 'triage', '--all', '--write', '--model', 'm1');
    // ASSERT
    expect(actual.all).toBeLessThanOrEqual(MOST_CALLS * 6);
    expect(numbers.map((number) => isReady(subject, number))).toContain(true);
  });
});
