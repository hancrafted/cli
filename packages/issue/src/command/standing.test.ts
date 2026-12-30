import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { scoreText } from '../fixtures/standing-fixtures.pure.ts';
import type { ScoreSeed } from '../fixtures/standing-fixtures.types.ts';
import { SCORES, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';

const WRITE = ['--write'];

const jsonLines = (text: string): unknown[] =>
  text
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown);

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

type Subject = ReturnType<typeof world>;

const triage = async (subject: Subject, number: number, ...flags: string[]) => {
  if (!subject.github.tickets.has(number)) subject.github.add(number);
  const result = await subject.run('triage', String(number), ...WRITE, ...flags);
  await subject.spend(60_000);
  return result;
};

const summaryOf = async (subject: Subject, ...flags: string[]) => {
  const { out } = await subject.run('summary', '--json', ...flags);
  const { parts, held } = JSON.parse(out) as {
    parts: { part: string; now: number; why: string[]; confirmed: unknown }[];
    held: string[];
  };
  return { held, parts: Object.fromEntries(parts.map((each) => [each.part, each])) };
};

const isClosed = (subject: Subject, number: number) => subject.github.tickets.get(number)?.open === false;

const agreed = async (subject: Subject, number: number, ...flags: string[]) => {
  const { parts } = await summaryOf(subject, ...flags);
  await triage(subject, number, ...flags);
  return [parts.closing?.now, isClosed(subject, number) ? 2 : 1];
};

const measure = (subject: Subject, name: string, seed: Partial<ScoreSeed>) => {
  const fields = configDocument().fields as unknown as ScoreSeed['fields'];
  const text = scoreText({ hash: subject.ports.hash, fields, skill: '# Triage', ...seed });
  subject.ports.fs.write(`${SCORES}/${name}.json` as AbsolutePath, text);
};

const fallen = async () => {
  const subject = world();
  await triage(subject, 12);
  subject.github.reopen(12);
  return subject;
};

const LATER = '2026-12-30T11:00:00Z';

const confirmedBar = (step: 1 | 2): WorldChanges => ({
  moving: { step },
  tweak: (document) => ({
    ...document,
    parts: { ...document.parts, closing: { ...document.parts.closing, bar: { confirmed: 2 } } },
  }),
});

describe('success cases', () => {
  it('earns, is switched on, falls and is lifted, with the summary giving the step of the write path', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 } });
    const steps: unknown[] = [];
    steps.push(await agreed(subject, 12, '--model', 'm1'));
    subject.configure({ moving: {} });
    // ACT
    steps.push(await agreed(subject, 13));
    subject.github.reopen(13);
    steps.push(await agreed(subject, 14));
    await subject.spend(3_600_000);
    subject.configure({ moving: { since: LATER } });
    steps.push(await agreed(subject, 15));
    // ASSERT
    expect(steps).toEqual([
      [1, 1],
      [2, 2],
      [1, 1],
      [2, 2],
    ]);
  });

  it('falls for a new model and acts again after a result of that model and a new since', async () => {
    // ARRANGE
    const subject = world();
    const steps: unknown[] = [await agreed(subject, 12, '--model', 'm2')];
    measure(subject, 'm2', { model: 'm2', at: '2026-12-30T10:30:00Z' });
    steps.push(await agreed(subject, 13, '--model', 'm2'));
    await subject.spend(3_600_000);
    subject.configure({ moving: { since: LATER } });
    // ACT
    steps.push(await agreed(subject, 14, '--model', 'm2'));
    // ASSERT
    expect(steps).toEqual([
      [1, 1],
      [1, 1],
      [2, 2],
    ]);
  });
});

describe('failure cases', () => {
  it.each<[string, WorldChanges, string]>([
    ['without a measured score', { measured: false }, 'no label score of this version'],
    ['with a score of another effort', { measured: { effort: 'high' } }, 'had another effort than now'],
    [
      'when the parts name no bar',
      {
        tweak: (document) => ({
          ...document,
          parts: Object.fromEntries(Object.entries(document.parts).map(([name, part]) => [name, noBar(part)])),
        }),
      },
      'the config names no bar for it',
    ],
  ])('does not act %s', async (_name, changes, reason) => {
    // ARRANGE
    const subject = world(changes);
    // ACT
    const step = await agreed(subject, 12, '--model', 'm1');
    // ASSERT
    const { parts } = await summaryOf(subject, '--model', 'm1');
    expect(step).toEqual([1, 1]);
    expect(parts.closing?.why.join(' ')).toContain(reason);
  });

  it('shows nothing about the fall on the ticket, and says it in the terminal and with --json', async () => {
    // ARRANGE
    const subject = await fallen();
    subject.github.add(13);
    // ACT
    const actual = await subject.run('triage', '13', ...WRITE, '--json');
    // ASSERT
    const [first] = jsonLines(actual.out) as { heldBack: string[] }[];
    expect(first?.heldBack).toEqual([expect.stringContaining('closing behaves as on step 1')]);
    const comment = subject.github.tickets.get(13)?.comments.at(-1)?.body;
    expect(comment).not.toContain('step 1');
    expect(comment).not.toContain('ticket 12');
  });

  it('is not lifted by a new result alone', async () => {
    // ARRANGE
    const subject = await fallen();
    measure(subject, 'again', { at: '2026-12-30T10:30:00Z' });
    // ACT
    const actual = await agreed(subject, 13);
    // ASSERT
    expect(actual).toEqual([1, 1]);
  });

  it('never acts in a run that does not know its model', async () => {
    // ARRANGE
    const subject = world({ model: false });
    // ACT
    const actual = await triage(subject, 12);
    // ASSERT
    expect(isClosed(subject, 12)).toBe(false);
    expect(actual.out).toContain('the model is not known; a run with --model names it');
  });

  it('says why when the label scores cannot be read', async () => {
    // ARRANGE
    const subject = world();
    subject.ports.fs.write(`${SCORES}/broken.json` as AbsolutePath, '{');
    // ACT
    const actual = await agreed(subject, 12);
    // ASSERT
    const { parts } = await summaryOf(subject);
    expect(actual).toEqual([1, 1]);
    expect(parts.closing?.why.join(' ')).toContain('the label scores cannot be read');
  });
});

function noBar<Part>(part: Part): Omit<Part, 'bar'> {
  const { bar: _bar, ...rest } = part as Part & { readonly bar?: unknown };
  return rest;
}

describe('edge cases', () => {
  it.each<[string, WorldChanges, string]>([
    ['of another version', confirmedBar(2), 'm2'],
    ['for a part that is on step 1', confirmedBar(1), 'm1'],
    ['when the model is not known', confirmedBar(2), 'auto'],
  ])('reads no old ticket %s', async (_name, changes, model) => {
    // ARRANGE
    const subject = await shownAndClosed(3);
    subject.configure({ ...changes, moving: { ...changes.moving, ...(changes.moving?.step === 2 ? SWITCHED : {}) } });
    subject.github.add(12);
    // ACT
    const actual = await trackerCalls(subject, 'triage', '12', '--write', '--model', model);
    // ASSERT
    expect([actual.events, actual.graphql]).toEqual([0, 0]);
  });

  const shownTwice = async () => {
    const subject = world(confirmedBar(1));
    for (const number of [12, 13]) await triage(subject, number, '--model', 'm1');
    for (const number of [12, 13]) subject.github.shut(number, 'completed');
    await subject.spend(3_600_000);
    return subject;
  };

  it('counts the confirmations for a bar, and shows them', async () => {
    // ARRANGE
    const subject = await shownTwice();
    // ACT
    const actual = await summaryOf(subject, '--model', 'm1');
    // ASSERT
    expect(actual.parts.closing?.confirmed).toBe(2);
  });

  it('acts once the bar of confirmations was met before since', async () => {
    // ARRANGE
    const subject = await shownTwice();
    subject.configure({ ...confirmedBar(2), moving: { since: '2026-12-30T11:00:00Z' } });
    // ACT
    const actual = await agreed(subject, 14, '--model', 'm1');
    // ASSERT
    expect(actual).toEqual([2, 2]);
  });

  it('shows the confirmations as unknown without the tracker, and not as 0', async () => {
    // ARRANGE
    const subject = await shownTwice();
    for (const call of ['issue', 'api']) subject.github.failures.add(call);
    // ACT
    const actual = await subject.run('summary', '--model', 'm1');
    // ASSERT
    expect(actual.out).toContain('confirmed: unknown');
    expect(actual.out).not.toContain('confirmed: 0');
  });

  const fortyMoves = async () => {
    const subject = world({ evidence: {} });
    const numbers = Array.from({ length: 40 }, (_, index) => index + 20);
    for (const number of numbers) await triage(subject, number);
    for (const number of [20, 30, 40]) subject.github.relabel(number, { add: 'performance' });
    return subject;
  };

  const trackerCalls = async (subject: Subject, ...argv: string[]) => {
    const before = subject.calls().length;
    await subject.run(...argv);
    const after = subject.calls().slice(before);
    const kinds = { list: /--state all/, view: /^issue view/, events: /events/, graphql: /graphql/ };
    return Object.fromEntries(
      Object.entries(kinds).map(([kind, pattern]) => [kind, after.filter((call) => pattern.test(call)).length]),
    );
  };

  it('asks for the list once and for the events of the 3 changed tickets when it writes', async () => {
    // ARRANGE
    const subject = await fortyMoves();
    subject.github.add(12);
    // ACT
    const actual = await trackerCalls(subject, 'triage', '12', '--write');
    // ASSERT
    expect([actual.list, actual.events, actual.graphql]).toEqual([1, 4, 0]);
  });

  it('asks once for each of the 40 tickets with a record in the summary', async () => {
    // ARRANGE
    const subject = await fortyMoves();
    // ACT
    const actual = await trackerCalls(subject, 'summary');
    // ASSERT
    expect(actual).toEqual({ list: 1, view: 40, events: 40, graphql: 0 });
  });

  it('reads no more old tickets for a bar of confirmations than the row needs', async () => {
    // ARRANGE
    const closingBar = confirmedBar(1);
    const subject = world(closingBar);
    const numbers = Array.from({ length: 40 }, (_, index) => index + 20);
    for (const number of numbers) await triage(subject, number, '--model', 'm1');
    for (const number of numbers) {
      subject.github.shut(number, 'completed');
      await subject.spend(2000);
    }
    await subject.spend(3_600_000);
    subject.configure({ ...confirmedBar(2), moving: { since: '2026-12-30T11:00:00Z' } });
    subject.github.add(12);
    // ACT
    const actual = await trackerCalls(subject, 'triage', '12', '--write', '--model', 'm1');
    // ASSERT
    expect([isClosed(subject, 12), actual.events, actual.graphql]).toEqual([true, 3, 2]);
  });

  const shownAndClosed = async (count: number, changes: WorldChanges = confirmedBar(1)) => {
    const subject = world(changes);
    const numbers = Array.from({ length: count }, (_, index) => index + 20);
    for (const number of numbers) {
      await triage(subject, number, '--model', 'm1');
      subject.github.shut(number, 'completed');
      await subject.spend(2000);
    }
    await subject.spend(3_600_000);
    return subject;
  };

  const SWITCHED = { since: '2026-12-30T11:00:00Z' };

  it('ends a row at an old ticket whose events cannot be read', async () => {
    // ARRANGE
    const subject = await shownAndClosed(3);
    subject.github.failures.add('api repos/octocat/tools/issues/21/events');
    subject.configure({ ...confirmedBar(2), moving: SWITCHED });
    // ACT
    const actual = await summaryOf(subject, '--model', 'm1');
    // ASSERT
    expect([actual.parts.closing?.now, actual.parts.closing?.why.join(' ')]).toEqual([
      1,
      expect.stringContaining('1 of 2 tickets of this version were confirmed in a row'),
    ]);
  });

  it('reads no events of old tickets that nobody touched', async () => {
    // ARRANGE
    const subject = world(confirmedBar(1));
    for (const number of [20, 21, 22]) {
      subject.github.add(number);
      await subject.run('triage', String(number), '--model', 'm1');
    }
    await subject.spend(3_600_000);
    subject.configure({ ...confirmedBar(2), moving: SWITCHED });
    subject.github.add(12);
    // ACT
    const actual = await trackerCalls(subject, 'triage', '12', '--write', '--model', 'm1');
    // ASSERT
    expect(actual.events).toBe(0);
  });

  it('counts every part as step 1 when a ticket that triage moved cannot be read', async () => {
    // ARRANGE
    const subject = world();
    await triage(subject, 12);
    subject.github.reopen(12);
    subject.github.failures.add('api repos/octocat/tools/issues/12/events');
    measure(subject, 'm2', { model: 'm2' });
    // ACT
    const actual = await summaryOf(subject, '--model', 'm2');
    // ASSERT
    expect(actual.parts.labels?.why.join(' ')).toContain('the verdicts cannot be read: ticket 12');
  });

  it('does not read the stored results of the check score as label scores', async () => {
    // ARRANGE
    const subject = world();
    subject.ports.fs.write(`${SCORES}/checks-1.json` as AbsolutePath, '{');
    // ACT
    const actual = await agreed(subject, 12, '--model', 'm1');
    // ASSERT
    expect(actual).toEqual([2, 2]);
  });

  it('says why when the folder of the scores cannot be listed', async () => {
    // ARRANGE
    const subject = world({ fs: (fs) => ({ list: (path) => (path === SCORES ? undefined : fs.list(path)) }) });
    // ACT
    const actual = await summaryOf(subject, '--model', 'm1');
    // ASSERT
    expect(actual.parts.closing?.why.join(' ')).toContain(`cannot list ${SCORES}`);
  });
});
