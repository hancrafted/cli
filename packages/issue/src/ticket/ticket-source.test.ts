import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { ghTicket, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { fileTicketSource } from './file-source.impure.ts';
import { githubTracker } from './github-tracker.impure.ts';
import type { TicketSource } from './ticket.types.ts';

const cwd = '/project' as AbsolutePath;
const file = '/project/tickets.json' as AbsolutePath;

interface Subject {
  readonly name: string;
  create(tickets: readonly Record<string, unknown>[]): TicketSource;
}

const SUBJECTS: readonly Subject[] = [
  {
    name: 'a JSON file',
    create: (tickets) => fileTicketSource(memoryPorts({ files: { [file]: JSON.stringify(tickets) } }), file),
  },
  {
    name: 'GitHub',
    create(tickets) {
      const ports = memoryPorts({
        respond: (request) => {
          const found = tickets.find((ticket) => String(ticket.number) === request.args[2]);
          const stderr = 'GraphQL: Could not resolve to an issue or pull request with the number of 99.';
          return found === undefined
            ? { code: 1, stdout: '', stderr, milliseconds: 1 }
            : { code: 0, stdout: JSON.stringify(found), stderr: '', milliseconds: 1 };
        },
      });
      return githubTracker(ports, { repository: 'octocat/tools', cwd });
    },
  },
];

describe('success cases', () => {
  it.each(SUBJECTS)('reads a ticket with its comments from $name', async (subject) => {
    // ARRANGE
    const expected = waitingTicket();
    // ACT
    const ticket = await subject.create([ghTicket()]).read('12');
    // ASSERT
    expect(ticket).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(SUBJECTS)('says so when $name holds no such ticket', async (subject) => {
    // ARRANGE
    const source = subject.create([ghTicket()]);
    // ACT
    const read = source.read('99');
    // ASSERT
    await expect(read).rejects.toThrow(/no ticket 99/);
  });

  it.each(SUBJECTS)('names the part of a ticket of $name that it cannot read', async (subject) => {
    // ARRANGE
    const source = subject.create([ghTicket({ labels: 'needs-triage' })]);
    // ACT
    const read = source.read('12');
    // ASSERT
    await expect(read).rejects.toThrow(/labels: must be a list/);
  });
});

describe('edge cases', () => {
  it.each(SUBJECTS)(
    'leaves out its own triage comment of $name, and keeps a copy of it by a stranger',
    async (subject) => {
      // ARRANGE
      const said = (body: string, viewerDidAuthor: boolean) => ({
        author: { login: 'hubot' },
        createdAt: '2026-12-02T00:00:00Z',
        body,
        viewerDidAuthor,
      });
      const marked = '<!-- hancrafted issue triage -->\nproposal';
      const source = subject.create([
        ghTicket({ comments: [said(marked, true), said(marked, false), said('mine', true)] }),
      ]);
      // ACT
      const ticket = await source.read('12');
      // ASSERT
      expect(ticket.comments.map((comment) => comment.text)).toEqual([marked, 'mine']);
    },
  );

  it.each(SUBJECTS)('reads a closed ticket of $name with no body and a deleted author', async (subject) => {
    // ARRANGE
    const source = subject.create([ghTicket({ state: 'CLOSED', body: '', author: null, comments: [] })]);
    // ACT
    const ticket = await source.read('12');
    // ASSERT
    expect(ticket).toMatchObject({ open: false, body: '', author: '', comments: [] });
  });
});
