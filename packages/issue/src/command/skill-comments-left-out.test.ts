import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { projectConfig } from '../fixtures/project-fixtures.pure.ts';
import { ghTicket, goodAnswer } from '../fixtures/triage-fixtures.pure.ts';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import { inProject, ticketIn } from './testing/project-world.impure.ts';

const world = (changes: WorldChanges = {}) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, changes);

type Subject = ReturnType<typeof world>;

const WRITE = ['triage', '12', '--write'];

const ALL = ['triage', '--all', '--write'];

const WORDS_OF_THE_SKILL = 'the reason of a machine';

const VISIBLE_LINE = `**Triage by the skill \`triage-ticket\`**, approved by the user.\n\n- \`bug\`: \`${WORDS_OF_THE_SKILL}\``;

const COMMENT = `<!-- hancrafted skill triage-ticket {"set":["bug"],"removed":[]} -->\n${VISIBLE_LINE}`;

const say = ({ github }: Subject, text: string, author = 'maintainer') => {
  const ticket = github.tickets.get(12);
  if (ticket) github.say(ticket, author, text);
};

const quoting = (quote: string) => {
  const { type, ...others } = goodAnswer().fields;
  return { fields: { ...others, type: type.map((choice) => ({ ...choice, quote })) } };
};

const COMMENTS_OF_THE_SKILL: readonly [string, string][] = [
  ['with its mark', COMMENT],
  ['with a mark that nobody can read', COMMENT.replace(',"removed":[]', '')],
  ['without its mark', VISIBLE_LINE],
];

const COMMENT_OF_TRIAGE = `<!-- hancrafted issue triage -->\n### Triage proposal\n${WORDS_OF_THE_SKILL}`;

describe('success cases', () => {
  it.each(COMMENTS_OF_THE_SKILL)('sends no comment of the skill to the agent %s', async (_name, text) => {
    // ARRANGE
    const subject = world();
    say(subject, text);
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.tasks()[0]?.message).not.toContain(WORDS_OF_THE_SKILL);
    expect(subject.records()[0]).toMatchObject({ kind: 'triaged', leftOutComments: 0 });
  });

  it('sends no comment of the skill or of triage from a ticket file, for a list too', async () => {
    // ARRANGE
    const { ticketFile: _ticketFile, ...config } = projectConfig();
    const comments = [COMMENT, COMMENT_OF_TRIAGE, 'It also takes 40 seconds.'].map((body) => ({
      createdAt: '2026-12-02T00:00:00Z',
      body,
    }));
    const tickets = [ghTicket({ number: 1, labels: [{ name: 'new' }], comments })];
    const file = ['--tickets', 'tickets.json'];
    // ACT
    const list = await inProject({ config, tickets, argv: ['triage', '--all', ...file] });
    const single = await inProject({ config, tickets, argv: ['triage', '1', ...file] });
    // ASSERT
    const sent = [list, single].map(({ tasks }) => tasks.map((task) => ticketIn(task)));
    expect(sent).toMatchObject([
      [{ comments: ['It also takes 40 seconds.'] }],
      [{ comments: ['It also takes 40 seconds.'] }],
    ]);
  });
});

describe('failure cases', () => {
  it('refuses a quote from a comment of the skill', async () => {
    // ARRANGE
    const subject = world({ answer: quoting(WORDS_OF_THE_SKILL) });
    say(subject, COMMENT);
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
  });

  it('refuses a quote from a comment of triage by another account', async () => {
    // ARRANGE
    const subject = world({ answer: quoting(WORDS_OF_THE_SKILL) });
    subject.github.permissions.set('hubot', 'write');
    say(subject, COMMENT_OF_TRIAGE, 'hubot');
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect([actual.code, subject.github.writes]).toEqual([1, []]);
  });

  it('drops the decision when the skill comments during the run', async () => {
    // ARRANGE
    const subject = world({ during: (github) => void github.say(github.tickets.get(12)!, 'maintainer', COMMENT) });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.records()[0]).toMatchObject({ kind: 'dropped', reasons: ['its comments changed'] });
  });

  it('counts a stranger who forges a mark among those whose comments were left out', async () => {
    // ARRANGE
    const subject = world();
    say(subject, COMMENT, 'octocat');
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.records()[0]).toMatchObject({ leftOutComments: 1 });
  });
});

describe('edge cases', () => {
  it('sends the comment of a person who mentions the skill in a sentence', async () => {
    // ARRANGE
    const subject = world();
    const text = 'I disagree with the triage by the skill `triage-ticket`: it is a wish.';
    say(subject, text);
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(subject.tasks()[0]?.message).toContain(text);
  });

  it('does not triage a ticket again because the skill commented', async () => {
    // ARRANGE
    const subject = world();
    await subject.run(...ALL);
    say(subject, COMMENT);
    // ACT
    const actual = await subject.run(...ALL);
    // ASSERT
    expect(actual.out).toContain('Ticket 12: skipped, already triaged.\n');
  });
});
