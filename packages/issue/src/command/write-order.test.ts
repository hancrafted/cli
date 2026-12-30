import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { goodAnswer } from '../fixtures/triage-fixtures.pure.ts';
import { INTENTS, RECORDS, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { Github, WorldChanges } from '../fixtures/triage-world.types.ts';

const world = (changes: WorldChanges = {}) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, { labelsStep: 2, ...changes });

type Subject = ReturnType<typeof world>;

const WRITE = ['triage', '12', '--write'];

const ALL = ['triage', '--all', '--write'];

const LABELS = ['bug', 'domain:markdown'];

const EDIT = 'issue edit';

const REFUSED = "issue triage: write: gh ended with code 1: failed to update: 'domain:markdown' not found\n";

const NEVER = new Promise<never>(() => undefined);

const ticketOf = ({ github }: { readonly github: Github }) => github.tickets.get(12) ?? github.add(12);

const bodyOf = (subject: Subject) => ticketOf(subject).comments.at(-1)?.body ?? '';

const refusing =
  (folder: AbsolutePath) =>
  (fs: Ports['fs']): Partial<Ports['fs']> => ({
    write(path, text, mode) {
      if (path.startsWith(folder)) throw new Error('ENOSPC: no space left on device');
      fs.write(path, text, mode);
    },
  });

async function cutAt(subject: Subject, call: string): Promise<void> {
  subject.github.before.set(call, () => NEVER);
  void subject.run(...WRITE);
  await new Promise((settled) => setTimeout(settled, 20));
  subject.github.before.clear();
}

describe('success cases', () => {
  it('reads the labels before the agent, and nothing between the second read and the writes', async () => {
    // ARRANGE
    let callsBeforeAgent = 0;
    const subject = world({ during: () => void (callsBeforeAgent = subject.calls().length) });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    const words = subject.calls().map((call) => call.split(' ').slice(0, 2).join(' '));
    expect(words.slice(0, callsBeforeAgent)).toEqual([
      'label list',
      'issue view',
      'api repos/octocat/tools/collaborators/maintainer/permission',
    ]);
    expect(words.slice(callsBeforeAgent)).toEqual(['issue view', 'issue edit', 'issue comment']);
  });

  it('saves the intent before the first label, under the ID of the decision', async () => {
    // ARRANGE
    const subject = world();
    let known: unknown;
    subject.github.before.set(EDIT, () => (known = subject.intents()));
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    const [record] = subject.records();
    expect(known).toEqual([{ id: record?.id, time: '2026-12-30T10:00:01.000Z', ticket: '12', labels: LABELS }]);
    expect(record?.written).toEqual({ comment: 'created', ownComments: 1, labels: LABELS });
  });

  it('says in the comment what happened to the labels, and that edits are overwritten', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(bodyOf(subject)).toContain('> Triage set ` bug `.');
    expect(bodyOf(subject)).toContain('The next run overwrites edits in this comment.');
  });

  it('reads no labels of the repository when triage may set none', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 1 });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.calls().filter((call) => call.startsWith('label'))).toEqual([]);
    expect(subject.intents()).toEqual([]);
  });

  it('needs no label to be there for a run that writes nothing', async () => {
    // ARRANGE
    const subject = world();
    subject.github.labels.splice(subject.github.labels.indexOf('domain:slots'), 1);
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect([actual.code, actual.err, subject.tasks().length]).toEqual([0, '', 1]);
  });

  it('takes all labels for set when they are there although the answer was lost', async () => {
    // ARRANGE
    const subject = world();
    subject.github.lost.add(EDIT);
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(actual.code).toBe(0);
    expect(subject.records()[0]).toMatchObject({ kind: 'triaged', written: { labels: LABELS } });
    expect(bodyOf(subject)).toContain('> Triage set ` bug `.');
  });
});

describe('failure cases', () => {
  it.each([
    ['one ticket', WRITE],
    ['all tickets', ALL],
  ])('stops before any agent for %s when the repository lacks a label that triage could set', async (_name, argv) => {
    // ARRANGE
    const subject = world();
    subject.github.labels.splice(subject.github.labels.indexOf('domain:slots'), 1);
    // ACT
    const actual = await subject.run(...argv);
    // ASSERT
    expect([actual.code, subject.tasks(), subject.github.writes]).toEqual([1, [], []]);
    expect(actual.err).toBe(
      "issue triage: the repository has no label domain:slots: run gh label create 'domain:slots' --repo octocat/tools\n",
    );
  });

  it('writes nothing to GitHub when the intent cannot be saved', async () => {
    // ARRANGE
    const subject = world({ fs: refusing(INTENTS) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
    expect(actual.err).toContain('ENOSPC');
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { labels: [] } });
  });

  it.each([
    ['one ticket', WRITE],
    ['all tickets', ALL],
  ])('names what was written for %s when the record cannot be saved', async (_name, argv) => {
    // ARRANGE
    const subject = world({ fs: refusing(RECORDS) });
    // ACT
    const actual = await subject.run(...argv);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(
      'issue triage: the decision is not recorded: ENOSPC: no space left on device. ' +
        'Written to the ticket: the comment, the labels bug, domain:markdown\n',
    );
  });

  it('fails when the record cannot take its name', async () => {
    // ARRANGE
    const subject = world({ fs: () => ({ rename: () => 'missing' }) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
  });

  it('reads the ticket again after a label write that GitHub refused, and records what is there', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set(EDIT, () => {
      ticketOf(subject).labels.push('bug');
      subject.github.labels.splice(subject.github.labels.indexOf('domain:markdown'), 1);
    });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, actual.err]).toEqual([1, REFUSED]);
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { comment: 'created', labels: ['bug'] } });
    expect(bodyOf(subject)).toContain('> Triage set ` bug `.');
    expect(bodyOf(subject)).toContain('> Triage could not set ` domain:markdown `.');
  });

  it.each([
    ['timed out', 'stalled', 'gh did not answer within 60 seconds'],
    ['got no clear answer', 'failures', 'gh ended with code 1: HTTP 502'],
  ] as const)('records unknown for labels that are absent after a write that %s', async (_how, kind, reason) => {
    // ARRANGE
    const subject = world();
    subject.github[kind].add(EDIT);
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, actual.err]).toEqual([1, `issue triage: write: ${reason}\n`]);
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { labels: 'unknown' } });
    expect(bodyOf(subject)).toContain('> It is unknown whether triage set ` bug `.');
  });

  it('records unknown when the ticket cannot be read after the failed write', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set(EDIT, () => subject.github.failures.add('issue view'));
    subject.github.lost.add(EDIT);
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.out).toContain('It is unknown whether triage set bug, domain:markdown.\n');
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { labels: 'unknown' } });
    expect(bodyOf(subject)).toContain('> It is unknown whether triage set ` bug `.');
  });

  it.each([
    ['is cut before it recorded what it wrote', (subject: Subject) => cutAt(subject, 'issue comment')],
    [
      'does not know what it wrote',
      async (subject: Subject) => {
        subject.github.lost.add(EDIT);
        subject.github.before.set(EDIT, () => subject.github.failures.add('issue view'));
        await subject.run(...WRITE);
        subject.github.before.clear();
        subject.github.failures.clear();
        subject.github.lost.clear();
      },
    ],
  ])('sets no label again that is gone after a run that %s', async (_name, first) => {
    // ARRANGE
    const subject = world();
    await first(subject);
    ticketOf(subject).labels = ['needs-triage'];
    subject.github.writes.length = 0;
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.github.writes.filter((write) => write.startsWith('label'))).toEqual([]);
    expect(bodyOf(subject)).toContain(
      '> It is unknown whether triage set a label of this field before, so it sets none.',
    );
  });

  it.each([
    ['record', RECORDS],
    ['intent', INTENTS],
  ])('writes no label for any ticket while a %s is unreadable, and names the file', async (_name, folder) => {
    // ARRANGE
    const subject = world();
    subject.github.add(13);
    subject.ports.fs.makeDirectory(folder, false);
    subject.ports.fs.write(`${folder}/broken.json` as AbsolutePath, '{"tick');
    // ACT
    const actual = await subject.run(...ALL);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, ['comment 12', 'comment 13']]);
    expect(actual.err).toContain(`no label was set, because ${folder}/broken.json is not valid JSON\n`);
    expect(bodyOf(subject)).toContain('> Triage set no label, because a record of its earlier runs cannot be read.');
  });

  it('writes no label while the folder of the records cannot be listed', async () => {
    // ARRANGE
    const list = (fs: Ports['fs']) => (path: AbsolutePath) => (path === RECORDS ? undefined : fs.list(path));
    const subject = world({ fs: (fs) => ({ list: list(fs) }) });
    subject.ports.fs.makeDirectory(RECORDS, false);
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.github.writes).toEqual(['comment 12']);
  });

  it('leaves a record when the second read fails', async () => {
    // ARRANGE
    const subject = world({ during: (github) => void github.failures.add('issue view') });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
    expect(subject.records()[0]).toMatchObject({
      kind: 'failed',
      proposal: goodAnswer(),
      reasons: ['write: gh ended with code 1: HTTP 502'],
    });
  });

  it('records a comment that fails beside the labels that were set', async () => {
    // ARRANGE
    const subject = world();
    subject.github.failures.add('issue comment');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { labels: LABELS } });
  });
});

describe('edge cases', () => {
  it('skips a pull request that carries the label of the waiting state, and starts no agent for it', async () => {
    // ARRANGE
    const subject = world();
    subject.github.add(12, { pullRequest: true });
    subject.github.add(13);
    // ACT
    const actual = await subject.run(...ALL);
    // ASSERT
    expect([actual.code, actual.err, subject.tasks().length]).toEqual([0, '', 1]);
    expect(actual.out).toContain('Ticket 12: skipped, it is a pull request.\n');
    expect(subject.github.writes).toEqual(['label 13 bug,domain:markdown', 'comment 13']);
  });

  it('writes nothing to a ticket that became a pull request while the agent ran', async () => {
    // ARRANGE
    const subject = world({ during: (github) => void github.add(12, { pullRequest: true }) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
    expect(actual.err).toContain('ticket 12 is a pull request');
  });

  it('starts no agent for a ticket that is closed between the list and its turn', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue view', () => (ticketOf(subject).open = false));
    // ACT
    const actual = await subject.run(...ALL);
    // ASSERT
    expect(subject.tasks()).toEqual([]);
    expect(actual.out).toContain('Ticket 12: skipped, it is not waiting any more.');
  });

  const READ = 1000;

  it.each([
    [540_000, { code: 0, writes: ['label 12 bug,domain:markdown', 'comment 12'] }],
    [540_001, { code: 1, writes: [] }],
  ])('begins a write only when 60 seconds are left, so after %d ms: %j', async (spent, expected) => {
    // ARRANGE
    const subject = world({ during: (_github, spend) => spend(spent) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect({ code: actual.code, writes: subject.github.writes }).toEqual(expected);
  });

  it('writes no comment when the labels took the rest of the 10 minutes', async () => {
    // ARRANGE
    const subject = world({ during: (_github, spend) => spend(540_000) });
    subject.github.before.set(EDIT, () => subject.spend(60_001));
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, ['label 12 bug,domain:markdown']]);
    expect(subject.records()[0]).toMatchObject({ kind: 'failed', written: { labels: LABELS } });
  });

  it.each([
    ['one ticket', WRITE],
    ['all tickets', ALL],
  ])('gives the agent only the time that the reads before it left for %s', async (_name, argv) => {
    // ARRANGE
    const subject = world({ labelsStep: 1 });
    subject.github.before.set('issue view', () => subject.spend(READ));
    // ACT
    await subject.run(...argv);
    // ASSERT
    expect(subject.tasks()[0]?.timeoutMilliseconds).toBe(600_000 - READ);
    expect(subject.records()[0]).toMatchObject({ milliseconds: 2 * READ });
  });

  it('gives each call of gh 60 seconds and lets it ask nothing', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(new Set(subject.sent.map(({ timeoutMilliseconds }) => timeoutMilliseconds))).toEqual(new Set([60_000]));
    expect(new Set(subject.sent.map(({ environment }) => environment.GH_PROMPT_DISABLED))).toEqual(new Set(['1']));
  });
});
