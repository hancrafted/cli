import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld, Github, WorldChanges } from '../fixtures/triage-world.types.ts';

const WRITE = ['triage', '12', '--write'];

const AGAIN = ['triage', '--all', '--write', '--again'];

const SOLVED: EvidenceWorld = { run: () => ({ exitCode: 10 }) };

const DONE: WorldChanges = { evidence: SOLVED };

const READY: WorldChanges = { evidence: {} };

const world = (changes: WorldChanges) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, { labelsStep: 2, moving: {}, ...changes });

type Subject = ReturnType<typeof world>;

interface Summary {
  readonly tickets: readonly {
    readonly lookAt: boolean;
    readonly ticket: string;
    readonly decisions: readonly { readonly verdicts: Record<string, string> }[];
  }[];
}

const summaryOf = async (subject: Subject) =>
  (JSON.parse((await subject.run('summary', '--json')).out) as Summary).tickets;

const verdictsOf = async (subject: Subject, part: string) =>
  (await summaryOf(subject))[0]?.decisions.map(({ verdicts }) => verdicts[part]);

const after = async (changes: WorldChanges, ...acts: readonly ((github: Github) => void)[]) => {
  const subject = world(changes);
  await subject.run(...WRITE);
  for (const act of acts) {
    await subject.spend(60_000);
    act(subject.github);
  }
  return subject;
};

const shown = (changes: WorldChanges): WorldChanges => ({ ...changes, moving: { step: 1 } });

const closeAs = (reason: 'completed' | 'not planned' | 'duplicate') => (github: Github) => github.shut(12, reason);

const label = (change: { readonly add?: string; readonly remove?: string }) => (github: Github) =>
  github.relabel(12, change);

const toReady = label({ add: 'ready-for-agent', remove: 'needs-triage' });

const unready = label({ remove: 'ready-for-agent' });

interface Case {
  readonly name: string;
  readonly changes: WorldChanges;
  readonly part: string;
  readonly acts: readonly ((github: Github) => void)[];
}

const reopen = (github: Github) => github.reopen(12);

const CONFIRMED: readonly Case[] = [
  {
    name: 'an own ready ticket that is built and then loses its label',
    changes: READY,
    part: 'ready',
    acts: [closeAs('completed'), unready],
  },
  {
    name: 'a ready proposal that is followed, built and then loses its label',
    changes: shown(READY),
    part: 'ready',
    acts: [toReady, closeAs('completed'), unready],
  },
];

const OVERRULED: readonly Case[] = [
  {
    name: 'a proposal to close, also when the Maintainer closes it rightly after a wrong closing',
    changes: shown(DONE),
    part: 'closing',
    acts: [closeAs('not planned'), reopen, closeAs('completed')],
  },
  {
    name: 'an own ready ticket that loses its label before it is closed',
    changes: READY,
    part: 'ready',
    acts: [unready, closeAs('completed')],
  },
  {
    name: 'an own ready ticket that is closed as not planned',
    changes: READY,
    part: 'ready',
    acts: [closeAs('not planned')],
  },
  {
    name: 'a followed ready proposal that is taken back',
    changes: shown(READY),
    part: 'ready',
    acts: [toReady, unready],
  },
  {
    name: 'a ready proposal of a ticket that is closed as not planned',
    changes: shown(READY),
    part: 'ready',
    acts: [toReady, closeAs('not planned')],
  },
  { name: 'an own closing whose reason is changed', changes: DONE, part: 'closing', acts: [closeAs('not planned')] },
  {
    name: 'a proposal to close a ticket that is made ready and built',
    changes: shown(DONE),
    part: 'closing',
    acts: [toReady, unready, closeAs('completed')],
  },
  {
    name: 'a proposal to close that is taken back',
    changes: shown(DONE),
    part: 'closing',
    acts: [closeAs('completed'), reopen],
  },
];

describe('success cases', () => {
  it.each(CONFIRMED)('confirms $name', async ({ changes, part, acts }) => {
    // ARRANGE
    const subject = await after(changes, ...acts);
    // ACT
    const actual = await verdictsOf(subject, part);
    // ASSERT
    expect(actual).toEqual(['confirmed']);
  });
});

describe('failure cases', () => {
  it.each([
    ['closing', DONE],
    ['ready', READY],
  ])('leaves the earlier decision about %s open when a later move of its own made the state', async (part, changes) => {
    // ARRANGE
    const subject = await after(shown(changes));
    subject.configure({ moving: { step: 2 } });
    await subject.run(...AGAIN);
    // ACT
    const actual = await verdictsOf(subject, part);
    // ASSERT
    expect(actual).toEqual(['open', 'open']);
  });

  it.each(OVERRULED)('overrules $name', async ({ changes, part, acts }) => {
    // ARRANGE
    const subject = await after(changes, ...acts);
    // ACT
    const actual = await verdictsOf(subject, part);
    // ASSERT
    expect(actual).toEqual(['overruled']);
  });
});

describe('edge cases', () => {
  it.each([
    ['a proposal to close', shown(DONE), 'closing'],
    ['a ready proposal', shown(READY), 'ready'],
    ['an own ready ticket', READY, 'ready'],
    ['an own closing', DONE, 'closing'],
  ])('counts a closing as duplicate neither for nor against %s', async (_name, changes, part) => {
    // ARRANGE
    const subject = await after(changes, closeAs('duplicate'));
    // ACT
    const actual = await verdictsOf(subject, part);
    // ASSERT
    expect(actual).toEqual(['unknown']);
  });

  it('judges a decision by what the Maintainer did before the next move of triage, and never by that move', async () => {
    // ARRANGE
    const subject = await after(shown(READY), toReady, label({ add: 'needs-triage', remove: 'ready-for-agent' }));
    subject.configure({ moving: { step: 2 } });
    await subject.run(...AGAIN);
    // ACT
    const actual = await verdictsOf(subject, 'ready');
    // ASSERT
    expect(actual).toEqual(['overruled', 'open']);
  });

  it('marks every fifth landed move, also one that is recorded as unknown, and keeps the marks on step 1', async () => {
    // ARRANGE
    const subject = world(READY);
    for (const number of [21, 22, 23, 24, 25]) {
      subject.github.add(number);
      if (number === 23) subject.github.before.set('issue view 23', () => cutOffAfterTheMove(subject, 23));
      await subject.run('triage', String(number), '--write');
      subject.github.failures.clear();
      await subject.spend(60_000);
    }
    const before = await summaryOf(subject);
    subject.configure({ moving: { step: 1 } });
    // ACT
    const actual = await summaryOf(subject);
    // ASSERT
    const marked = [before, actual].map((all) => all.filter(({ lookAt }) => lookAt).map(({ ticket }) => ticket));
    expect(JSON.stringify(subject.records())).toContain('"made":"unknown"');
    expect(marked).toEqual([['25'], ['25']]);
  });
});

function cutOffAfterTheMove({ github }: Subject, number: number): void {
  if (github.tickets.get(number)?.labels.includes('ready-for-agent') === true) github.failures.add('issue view');
}
