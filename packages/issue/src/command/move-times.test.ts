import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { evidenceAnswer } from '../fixtures/evidence-fixtures.pure.ts';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const WRITE = ['triage', '12', '--write'];

const MINUTE = 60_000;

const READY_CALL = 'issue edit 12 --repo octocat/tools --add-label ready-for-agent';

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

type Subject = ReturnType<typeof world>;

const moveOf = (subject: Subject): unknown => {
  const written = subject.records().at(-1)?.written as { readonly move?: unknown } | undefined;
  return written?.move;
};

describe('success cases', () => {
  it('gives the agent and the checks only what is left of the 10 minutes', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('api repos/octocat/tools/collaborators', () => subject.spend(4 * MINUTE));
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.tasks()[0]?.timeoutMilliseconds).toBe(6 * MINUTE);
  });

  it('waits for GitHub to show the event of its closing', async () => {
    // ARRANGE
    const subject = world();
    const { events } = subject.github;
    const kept: { list?: readonly object[] } = {};
    subject.github.before.set('api repos/octocat/tools/issues/12/events', () => {
      const list = events.get(12) ?? [];
      if (kept.list === undefined) events.delete(12);
      else events.set(12, kept.list);
      kept.list = list;
    });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, moveOf(subject)]).toEqual([0, expect.objectContaining({ made: true })]);
  });
});

describe('failure cases', () => {
  it('does not begin the move after the 10 minutes', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue edit', () => subject.spend(11 * MINUTE));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.tickets.get(12)?.open]).toEqual([1, true]);
    expect(actual.err).toContain('move the ticket: longer than 10 minutes');
  });

  it('records no move that GitHub refused', async () => {
    // ARRANGE
    const subject = world({ evidence: {} });
    const { labels } = subject.github;
    subject.github.before.set(READY_CALL, () => labels.splice(labels.indexOf('ready-for-agent'), 1));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, moveOf(subject)]).toEqual([1, undefined]);
    expect(subject.github.tickets.get(12)?.comments[0]?.body).not.toContain('Triage decided to move this ticket');
  });

  it('does not move after a label that could not be set', async () => {
    // ARRANGE
    const subject = world();
    subject.github.failures.add('issue edit');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.tickets.get(12)?.open]).toEqual([1, true]);
    expect(actual.out).toContain('the labels of the fields were not all set');
  });
});

describe('edge cases', () => {
  it('shows a script in the terminal and with --json without the characters that act on the terminal', async () => {
    // ARRANGE
    const output = 'a\u001b[2Kb\r\nc\u202e';
    const answer = evidenceAnswer({ check: { script: 'exit 10', covers: 'x' } });
    const changes = { evidence: { run: () => ({ exitCode: 10, output }) }, answer };
    // ACT
    const actual = [await world(changes).run('triage', '12'), await world(changes).run('triage', '12', '--json')];
    // ASSERT
    expect(actual[0]?.out).toContain('    a[2Kb\n    c\n');
    expect(actual[1]?.out).toContain(JSON.stringify('a[2Kb\nc'));
  });

  it('judges a decision only by what happened after it', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 }, evidence: {} });
    subject.github.relabel(12, { add: 'ready-for-agent' });
    subject.github.relabel(12, { remove: 'ready-for-agent' });
    await subject.spend(MINUTE);
    await subject.run(...WRITE);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain('ready open');
  });
});
