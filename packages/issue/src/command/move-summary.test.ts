import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld, Github, WorldChanges } from '../fixtures/triage-world.types.ts';

const WRITE = ['triage', '12', '--write'];

const SOLVED: EvidenceWorld = { run: () => ({ exitCode: 10 }) };

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: {}, ...changes },
  );

type Subject = ReturnType<typeof world>;

interface Summary {
  readonly held: string[];
  readonly tickets: readonly {
    readonly ticket: string;
    readonly lookAt: boolean;
    readonly overruled: string[];
    readonly decisions: readonly { readonly evidence: unknown; readonly verdicts: Record<string, string> }[];
  }[];
}

const summaryOf = async (subject: Subject): Promise<Summary> =>
  JSON.parse((await subject.run('summary', '--json')).out) as Summary;

const verdictsOf = async (subject: Subject) => (await summaryOf(subject)).tickets[0]?.decisions.at(-1)?.verdicts;

const written = async (changes: WorldChanges, then: (github: Github) => void = () => undefined) => {
  const subject = world(changes);
  await subject.run(...WRITE);
  await subject.spend(60_000);
  then(subject.github);
  return subject;
};

const shown: WorldChanges = { moving: { step: 1 }, evidence: SOLVED };

const shownReady: WorldChanges = { moving: { step: 1 } };

describe('success cases', () => {
  it.each([
    [
      'closes it as completed',
      { changes: shown, act: (github: Github) => github.shut(12, 'completed'), part: 'closing', verdict: 'confirmed' },
    ],
    [
      'closes it as not planned',
      {
        changes: shown,
        act: (github: Github) => github.shut(12, 'not planned'),
        part: 'closing',
        verdict: 'overruled',
      },
    ],
    ['does nothing', { changes: shown, act: () => undefined, part: 'closing', verdict: 'open' }],
    [
      'gives it the label',
      {
        changes: shownReady,
        act: (github: Github) => github.relabel(12, { add: 'ready-for-agent', remove: 'needs-triage' }),
        part: 'ready',
        verdict: 'confirmed',
      },
    ],
    [
      'gives it another state',
      {
        changes: shownReady,
        act: (github: Github) => github.relabel(12, { add: 'needs-refinement', remove: 'needs-triage' }),
        part: 'ready',
        verdict: 'overruled',
      },
    ],
    ['does nothing to a ready one', { changes: shownReady, act: () => undefined, part: 'ready', verdict: 'open' }],
  ] as const)('judges a proposed move when the Maintainer %s', async (_name, { changes, act, part, verdict }) => {
    // ARRANGE
    const subject = await written(changes, act);
    // ACT
    const actual = await verdictsOf(subject);
    // ASSERT
    expect(actual?.[part]).toBe(verdict);
  });

  it.each([
    ['stands', { evidence: SOLVED, act: () => undefined, part: 'closing', verdict: 'open' }],
    [
      'is reopened',
      { evidence: SOLVED, act: (github: Github) => github.reopen(12), part: 'closing', verdict: 'overruled' },
    ],
    [
      'loses its ready label',
      {
        evidence: {},
        act: (github: Github) => github.relabel(12, { remove: 'ready-for-agent' }),
        part: 'ready',
        verdict: 'overruled',
      },
    ],
    [
      'waits again',
      {
        evidence: {},
        act: (github: Github) => github.relabel(12, { add: 'needs-triage' }),
        part: 'ready',
        verdict: 'overruled',
      },
    ],
    [
      'is built and closed',
      { evidence: {}, act: (github: Github) => github.shut(12, 'completed'), part: 'ready', verdict: 'confirmed' },
    ],
  ] as const)('judges an own move of a ticket that %s', async (_name, { evidence, act, part, verdict }) => {
    // ARRANGE
    const subject = await written({ evidence }, act);
    // ACT
    const actual = await verdictsOf(subject);
    // ASSERT
    expect(actual?.[part]).toBe(verdict);
  });

  it('shows a reopened own closing as overruled, with the reason of the fall back', async () => {
    // ARRANGE
    const subject = await written({ evidence: SOLVED }, (github) => github.reopen(12));
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain('  overruled: triage moved it to done, and it was reopened\n');
    expect(actual.out).toMatch(/closing behaves as on step 1, because it fell back on \S+: ticket 12/);
    expect(actual.out).toContain('  evidence: check solved with exit code 10, proposes done\n');
  });

  it('names every fifth ticket that triage made ready by itself, by order in time', async () => {
    // ARRANGE
    const subject = world();
    const numbers = [30, 29, 28, 27, 26, 25, 24, 23, 22, 21];
    for (const number of numbers) subject.github.add(number);
    for (const number of numbers) {
      await subject.run('triage', String(number), '--write');
      await subject.spend(60_000);
    }
    // ACT
    const actual = await summaryOf(subject);
    // ASSERT
    expect(actual.tickets.filter(({ lookAt }) => lookAt).map(({ ticket }) => ticket)).toEqual(['21', '26']);
  });
});

describe('failure cases', () => {
  it('does not take its own closing for the word of the Maintainer on the labels', async () => {
    // ARRANGE
    const subject = await written({ evidence: SOLVED });
    // ACT
    const actual = await verdictsOf(subject);
    // ASSERT
    expect(actual?.labels).toBe('open');
  });

  it('says that the verdict of a move is unknown without the tracker', async () => {
    // ARRANGE
    const subject = await written({ evidence: SOLVED });
    // ACT
    const actual = await subject.run('summary', '--offline');
    // ASSERT
    expect(actual.out).toContain('closing unknown');
  });
});

describe('edge cases', () => {
  it('keeps a reopened closing overruled when the Maintainer closes the ticket again', async () => {
    // ARRANGE
    const subject = await written({ evidence: SOLVED }, (github) => {
      github.reopen(12);
      github.shut(12, 'completed');
    });
    // ACT
    const actual = await verdictsOf(subject);
    // ASSERT
    expect(actual?.closing).toBe('overruled');
  });

  it('gives no verdict of a move for a state that no part moves to', async () => {
    // ARRANGE
    const subject = await written({ evidence: { run: () => ({ exitCode: 1 }) } });
    // ACT
    const actual = await verdictsOf(subject);
    // ASSERT
    expect([actual?.closing, actual?.ready]).toEqual([undefined, undefined]);
  });
});
