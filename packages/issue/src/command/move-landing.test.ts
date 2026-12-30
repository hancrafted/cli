import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld, Github, WorldChanges } from '../fixtures/triage-world.types.ts';

const WRITE = ['triage', '12', '--write'];

const READY_CALL = 'issue edit 12 --repo octocat/tools --add-label ready-for-agent';

const SOLVED: EvidenceWorld = { run: () => ({ exitCode: 10 }) };

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: SOLVED, ...changes },
  );

type Subject = ReturnType<typeof world>;

const commentOf = ({ github }: Subject): string => github.tickets.get(12)?.comments[0]?.body ?? '';

const moveOf = (subject: Subject): unknown => {
  const written = subject.records().at(-1)?.written as { readonly move?: unknown } | undefined;
  return written?.move;
};

const stateWrites = ({ github }: Subject): readonly string[] =>
  github.writes.filter((write) => write.startsWith('close') || write.includes('ready-for-agent'));

const movedByHalf = async () => {
  const subject = world({ evidence: {} });
  subject.github.before.set(READY_CALL, () => {
    subject.github.relabel(12, { add: 'ready-for-agent' });
    subject.github.failures.add(READY_CALL);
  });
  const run = await subject.run(...WRITE);
  return { subject, run };
};

describe('success cases', () => {
  it('names the commit that was checked, short and with a link, also when the state stays', async () => {
    // ARRANGE
    const subject = world({ moving: { step: 1 } });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).toContain('> commit: [c0ffee](https://github.com/octocat/tools/commit/c0ffee)\n');
  });

  it('prints with --json what it moved, or why the state stays', async () => {
    // ARRANGE
    const moved = world();
    const stays = world();
    stays.github.push('beef');
    // ACT
    const actual = [await moved.run(...WRITE, '--json'), await stays.run(...WRITE, '--json')];
    // ASSERT
    const why = 'the check ran on commit c0ffee, and the default branch on GitHub is at beef';
    expect(actual.map(({ out }) => (JSON.parse(out) as { move: unknown }).move)).toEqual([
      { to: 'done', made: true },
      { to: 'done', made: false, reasons: [why] },
    ]);
  });
});

describe('failure cases', () => {
  it('fails a run that moved a ticket only by half, and records it as that', async () => {
    // ARRANGE
    const half = 'the ticket has the labels ready-for-agent and needs-triage after the move to ready-for-agent';
    // ACT
    const { subject, run } = await movedByHalf();
    // ASSERT
    expect([run.code, moveOf(subject)]).toEqual([1, expect.objectContaining({ made: 'half' })]);
    expect(run.err).toContain(half);
    expect(run.out).toContain('Triage moved the ticket only by half to ready-for-agent.');
  });

  it('names a ticket with the labels of two states and does not judge it', async () => {
    // ARRANGE
    const { subject } = await movedByHalf();
    const two = 'ticket 12 has the labels of 2 states, "needs-triage" and "ready-for-agent": remove all but one';
    // ACT
    const alone = await subject.run(...WRITE);
    const all = await subject.run('triage', '--all', '--write', '--again');
    // ASSERT
    expect([alone.code, alone.err]).toEqual([1, `issue triage: check the ticket: ${two}\n`]);
    expect(all.out).toContain(`Ticket 12: skipped, ${two}.\n`);
    expect(subject.records().at(-1)).toMatchObject({ ticket: '12', kind: 'skipped', reasons: [two] });
    expect(subject.tasks()).toHaveLength(1);
  });

  it.each([
    ['before the comment', 'issue comment', 'Triage proposes ` done ` and leaves the state as it is'],
    ['after the comment', 'issue edit', 'the default branch on GitHub is at beef'],
  ])('does not move when a new commit is on the default branch %s', async (_name, call, told) => {
    // ARRANGE
    const subject = world();
    subject.github.before.set(call, () => subject.github.push('beef'));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, stateWrites(subject)]).toEqual([0, []]);
    expect(commentOf(subject)).toContain(told);
    expect(commentOf(subject)).not.toContain('Triage decided to move this ticket');
  });

  it('does not move when the present commit of the default branch cannot be read', async () => {
    // ARRANGE
    const subject = world();
    subject.github.failures.add('api repos/octocat/tools/commits');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(stateWrites(subject)).toEqual([]);
    expect(subject.github.writes.filter((write) => write.includes('comment'))).toEqual(['comment 12']);
    expect(actual.out).toContain('the present commit of the default branch cannot be read');
  });

  it.each([
    [
      'a comment',
      (github: Github) => github.say(github.add(12, github.tickets.get(12)), 'maintainer', 'wait'),
      'comments',
    ],
    ['a new title', (github: Github) => github.add(12, { ...github.tickets.get(12), title: 'new' }), 'title'],
    ['a label', (github: Github) => github.relabel(12, { add: 'performance' }), 'labels'],
  ])('leaves the state after %s between its own comment and the move', async (_name, act, changed) => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue edit 12', () => act(subject.github));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, stateWrites(subject), moveOf(subject)]).toEqual([0, [], undefined]);
    expect(commentOf(subject)).toContain(`after the comment was written, its ${changed} changed`);
    expect(commentOf(subject)).not.toContain('Triage decided to move this ticket');
  });

  it.each([
    ['somebody else', { reason: 'completed', by: 'octocat', why: 'octocat closed the ticket meanwhile' }],
    [
      'the Maintainer with another reason',
      { reason: 'not planned', by: undefined, why: 'the ticket was closed as not planned meanwhile' },
    ],
  ] as const)('takes no closing by %s for its own', async (_name, { reason, by, why }) => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue close', () => subject.github.shut(12, reason, by));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(moveOf(subject)).toBeUndefined();
    expect(actual.out).toContain(why);
    expect(commentOf(subject)).not.toContain('Triage decided to move this ticket');
  });

  it('moves nothing when the config switches comments off', async () => {
    // ARRANGE
    const subject = world({ writes: { comment: false } });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(stateWrites(subject)).toEqual([]);
    expect(actual.out).toContain('the config switches comments off, and a move needs its evidence in one');
  });

  it.each([
    ['a ticket', (github: Github) => github.add(12, { author: 'stranger' })],
    ['a comment', (github: Github) => github.say(github.add(12), 'stranger', 'it is solved')],
  ])('never moves %s of a stranger', async (_name, act) => {
    // ARRANGE
    const subject = world();
    act(subject.github);
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, stateWrites(subject)]).toEqual([0, []]);
    expect(actual.out).toContain('the ticket or a comment on it is by somebody without write access');
  });
});

describe('edge cases', () => {
  it('counts a move that GitHub made although gh reported a problem', async () => {
    // ARRANGE
    const subject = world();
    subject.github.lost.add('issue close');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, moveOf(subject)]).toEqual([0, expect.objectContaining({ made: true })]);
  });

  it('makes no claim about a move that gh reports and GitHub does not show', async () => {
    // ARRANGE
    const subject = world();
    const { events } = subject.github;
    subject.github.before.set('api repos/octocat/tools/issues/12/events', () => void events.delete(12));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, moveOf(subject)]).toEqual([1, expect.objectContaining({ made: 'unknown' })]);
    expect(actual.err).toContain('GitHub took the move, and does not show it');
  });

  it('counts a refused move as not made', async () => {
    // ARRANGE
    const subject = world();
    subject.github.failures.add('issue close');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(subject.github.tickets.get(12)?.open).toBe(true);
  });
});
