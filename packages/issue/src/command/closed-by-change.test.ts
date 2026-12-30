import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { Github, WorldChanges } from '../fixtures/triage-world.types.ts';

const MINUTE = 60_000;

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { moving: { step: 1 }, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

const decidedThen = async (act: (github: Github) => void, changes: WorldChanges = {}) => {
  const subject = world(changes);
  await subject.run('triage', '12', '--write');
  await subject.spend(MINUTE);
  act(subject.github);
  await subject.spend(MINUTE);
  return subject;
};

describe('success cases', () => {
  it.each([
    ['pull request 51', (github: Github) => github.merge(12, 51, { closes: true })],
    ['commit c0ffee1', (github: Github) => github.commit(12, 'c0ffee1234567')],
  ])('does not count it as already solved when %s closed the ticket after the decision', async (change, act) => {
    // ARRANGE
    const subject = await decidedThen(act);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain(`closing unknown (${change} closed it after the decision)\n`);
  });

  it('confirms a ready ticket that a pull request closed', async () => {
    // ARRANGE
    const act = (github: Github) => github.merge(12, 51, { closes: true });
    const subject = await decidedThen(act, { moving: { step: 2 }, labelsStep: 2, evidence: {} });
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain('ready confirmed');
  });
});

describe('failure cases', () => {
  it('does not count it as already solved when a human closed it after a linked pull request was merged', async () => {
    // ARRANGE
    const subject = await decidedThen((github) => {
      github.merge(12, 51, { closes: false });
      github.shut(12, 'completed');
    });
    // ACT
    const actual = await subject.run('summary', '--json');
    // ASSERT
    expect(JSON.parse(actual.out)).toMatchObject({
      tickets: [
        {
          decisions: [
            { verdicts: { closing: 'unknown' }, why: { closing: 'pull request 51 closed it after the decision' } },
          ],
        },
      ],
    });
  });

  it('gives no verdict of a ticket whose closing cannot be read', async () => {
    // ARRANGE
    const subject = await decidedThen((github) => github.shut(12, 'completed'));
    subject.github.failures.add('api graphql');
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain('closing unknown');
    expect(actual.err).toContain('issue summary: ticket 12: ');
  });
});

describe('edge cases', () => {
  it('confirms a closing by hand when the linked pull request was merged before the decision or after the closing', async () => {
    // ARRANGE
    const before = world();
    before.github.merge(12, 51, { closes: false });
    await before.spend(MINUTE);
    await before.run('triage', '12', '--write');
    await before.spend(MINUTE);
    before.github.shut(12, 'completed');
    const later = await decidedThen((github) => github.shut(12, 'completed'));
    later.github.merge(12, 52, { closes: false });
    // ACT
    const actual = [await before.run('summary'), await later.run('summary')];
    // ASSERT
    expect(actual.map(({ out }) => out.includes('closing confirmed\n'))).toEqual([true, true]);
  });

  it('asks who closed a ticket only when it was closed', async () => {
    // ARRANGE
    const subject = await decidedThen(() => undefined);
    // ACT
    await subject.run('summary');
    // ASSERT
    expect(subject.calls().filter((call) => call.startsWith('api graphql'))).toEqual([]);
  });
});
