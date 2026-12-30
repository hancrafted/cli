import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { INTENTS, RECORDS, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const world = (changes: WorldChanges = {}) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, changes);

type Subject = ReturnType<typeof world>;

const ALL = ['triage', '--all', '--write'];

const SKIPPED = 'Ticket 12: skipped, already triaged.\n';

const HASH_LINE = /^<!-- hancrafted issue triage -->\n<!-- ticketHash \S+ -->\n### Triage proposal\n/;

const ticketOf = ({ github }: Subject) => github.tickets.get(12) ?? github.add(12);

const bodyOf = (subject: Subject) => ticketOf(subject).comments.at(-1)?.body ?? '';

const forget = ({ ports: { fs } }: Subject) => {
  for (const folder of [RECORDS, INTENTS])
    for (const { name } of fs.list(folder) ?? []) fs.remove(`${folder}/${name}` as AbsolutePath);
};

const triagedThen = async (subject: Subject, change: (subject: Subject) => void) => {
  await subject.run(...ALL);
  change(subject);
  return subject.run(...ALL);
};

function asTheOtherAccount(subject: Subject): void {
  for (const comment of ticketOf(subject).comments)
    comment.author = comment.author === 'maintainer' ? 'hubot' : 'maintainer';
}

describe('success cases', () => {
  it('writes a hash of the ticket under the marker of its comment', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    await subject.run(...ALL);
    // ASSERT
    expect(bodyOf(subject)).toMatch(HASH_LINE);
  });

  it('skips an unchanged ticket by its comment alone, without any record', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 2 });
    // ACT
    const actual = await triagedThen(subject, forget);
    // ASSERT
    expect(actual.out).toContain(SKIPPED);
    expect(subject.tasks()).toHaveLength(1);
  });

  it('skips an unchanged ticket for each of two accounts that triaged it', async () => {
    // ARRANGE
    const subject = world();
    subject.github.permissions.set('hubot', 'write');
    // ACT
    for (const _turn of [1, 2, 3, 4]) {
      await subject.run(...ALL);
      asTheOtherAccount(subject);
    }
    // ASSERT
    expect(subject.tasks()).toHaveLength(2);
    expect(subject.tasks()[1]?.message).not.toContain('Triage proposal');
  });

  const UNCHANGED: readonly (readonly [string, (subject: Subject) => void])[] = [
    ['its labels are in another order', (subject) => void ticketOf(subject).labels.reverse()],
    ['the config changed', (subject) => subject.configure({ concernStep: 2 })],
    ['a stranger commented', (subject) => subject.github.say(ticketOf(subject), 'stranger', 'me too')],
  ];

  it.each(UNCHANGED)('skips a ticket again when %s', async (_why, change) => {
    // ARRANGE
    const subject = world({ labelsStep: 2 });
    subject.github.permissions.set('stranger', 'read');
    // ACT
    const actual = await triagedThen(subject, change);
    // ASSERT
    expect(actual.out).toContain(SKIPPED);
  });
});

describe('failure cases', () => {
  const CHANGED: readonly (readonly [string, (subject: Subject) => void])[] = [
    ['a person removed a label', (subject) => void (ticketOf(subject).labels = ['needs-triage', 'domain:markdown'])],
    ['a person added a label', (subject) => void ticketOf(subject).labels.push('wontfix')],
    ['its title changed', (subject) => void (ticketOf(subject).title += '!')],
    ['its body changed', (subject) => void (ticketOf(subject).body += ' Again.')],
    ['a person who may write commented', (subject) => subject.github.say(ticketOf(subject), 'maintainer', 'now')],
  ];

  it.each(CHANGED)('triages a ticket again when %s', async (_why, change) => {
    // ARRANGE
    const subject = world({ labelsStep: 2 });
    // ACT
    const actual = await triagedThen(subject, change);
    // ASSERT
    expect(actual.out).not.toContain(SKIPPED);
    expect(subject.tasks()).toHaveLength(2);
  });

  it('sets a removed label again in the next run', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 2 });
    // ACT
    await triagedThen(subject, (each) => void (ticketOf(each).labels = ['needs-triage']));
    // ASSERT
    expect(ticketOf(subject).labels).toEqual(['needs-triage', 'bug', 'domain:markdown']);
  });

  it.each(['read', 'write'])(
    'lets a comment with the hash of the ticket cause no skip, by an author who may %s',
    async (right) => {
      // ARRANGE
      const subject = world();
      await subject.run(...ALL);
      const [own] = ticketOf(subject).comments;
      ticketOf(subject).comments.length = 0;
      subject.github.permissions.set('hubot', right);
      subject.github.say(ticketOf(subject), 'hubot', own?.body ?? '');
      // ACT
      const actual = await subject.run(...ALL);
      // ASSERT
      expect(actual.out).not.toContain(SKIPPED);
      expect(subject.records().at(-1)).toMatchObject({ leftOutComments: right === 'read' ? 1 : 0 });
    },
  );

  const UNHASHED: readonly (readonly [string, (subject: Subject) => void])[] = [
    ['the labels were refused', (subject) => void subject.github.labels.splice(0)],
    ['nobody knows whether the labels were set', (subject) => void subject.github.stalled.add('issue edit')],
  ];

  it.each(UNHASHED)('writes no hash and triages again when %s', async (_why, arrange) => {
    // ARRANGE
    const subject = world({ labelsStep: 2 });
    const known = [...subject.github.labels];
    subject.github.before.set('issue edit', () => arrange(subject));
    // ACT
    await subject.run(...ALL);
    const first = bodyOf(subject);
    subject.github.before.clear();
    subject.github.stalled.clear();
    subject.github.labels.push(...known);
    await subject.run(...ALL);
    // ASSERT
    expect(first).toContain('### Triage proposal');
    expect(first).not.toContain('ticketHash');
    expect(subject.tasks()).toHaveLength(2);
  });
});

describe('edge cases', () => {
  it.each([
    ['a person reopened it after triage closed it', 10, false],
    ['GitHub refused to make it ready', 20, true],
  ])('writes no hash and triages a ticket again when %s', async (_why, exitCode, isRefused) => {
    // ARRANGE
    const subject = world({ labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode }) } });
    const { github } = subject;
    const known = [...github.labels];
    ticketOf(subject).labels.push('bug', 'domain:markdown');
    github.before.set('issue edit', () => void github.labels.splice(0));
    await subject.run(...ALL);
    const first = { body: bodyOf(subject), open: ticketOf(subject).open };
    github.before.clear();
    github.labels.splice(0, github.labels.length, ...known);
    if (!first.open) github.reopen(12);
    // ACT
    await subject.run(...ALL);
    // ASSERT
    expect(first).toEqual({ body: expect.stringContaining('### Triage proposal'), open: isRefused });
    expect(first.body).not.toContain('ticketHash');
    expect(subject.tasks()).toHaveLength(2);
  });

  const NEVER_HASHED: readonly (readonly [string, WorldChanges, readonly string[]])[] = [
    ['without --write', {}, ['triage', '--all']],
    ['with comments switched off', { writes: { comment: false } }, ALL],
  ];

  it.each(NEVER_HASHED)('triages each time %s', async (_how, changes, argv) => {
    // ARRANGE
    const subject = world(changes);
    // ACT
    await subject.run(...argv);
    await subject.run(...argv);
    // ASSERT
    expect(subject.tasks()).toHaveLength(2);
  });

  it('triages a ticket with a comment from before the hash, and skips it from then on', async () => {
    // ARRANGE
    const subject = world();
    subject.github.say(ticketOf(subject), 'maintainer', '<!-- hancrafted issue triage -->\n### Triage proposal');
    // ACT
    await subject.run(...ALL);
    const actual = await subject.run(...ALL);
    // ASSERT
    expect([ticketOf(subject).comments.length, subject.tasks().length]).toEqual([1, 1]);
    expect(actual.out).toContain(SKIPPED);
  });

  it('reads the hash of a comment that was saved with the line ends of a browser', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    const actual = await triagedThen(subject, (each) => {
      const [own] = ticketOf(each).comments;
      if (own) own.body = own.body.replaceAll('\n', '\r\n');
    });
    // ASSERT
    expect(actual.out).toContain(SKIPPED);
  });
});
