import { describe, expect, it } from 'vitest';
import { projectTicket } from '../fixtures/project-fixtures.pure.ts';
import { inProject } from './testing/project-world.impure.ts';

const one = (name: string) => ['triage', name, '--tickets', 'tickets.json', '--json'];

describe('success cases', () => {
  it('triages one ticket of the file of the project by its own name, without a tracker', async () => {
    // ARRANGE
    const argv = one('REQ-3');
    // ACT
    const actual = await inProject({ argv });
    // ASSERT
    expect([actual.code, JSON.parse(actual.out).proposal.fields.priority[0].value]).toEqual([0, 'P1']);
  });
});

describe('failure cases', () => {
  it.each([
    ['closed', [projectTicket('REQ-9', 'x', { status: 'done' })], 'check the ticket: ticket REQ-9 is closed'],
    ['not in the file', [], 'there is no ticket REQ-9'],
  ])('starts no agent for a ticket that is %s', async (_name, tickets, problem) => {
    // ARRANGE
    const argv = one('REQ-9');
    // ACT
    const actual = await inProject({ argv, tickets });
    // ASSERT
    expect([actual.code, actual.out.includes(problem), actual.tasks.length]).toEqual([1, true, 0]);
  });

  it('refuses a name of a ticket with a control character', async () => {
    // ARRANGE
    const argv = one('REQ\u001b9');
    // ACT
    const actual = await inProject({ argv });
    // ASSERT
    expect([actual.code, actual.err.includes('holds no control character')]).toEqual([2, true]);
  });
});

describe('edge cases', () => {
  it('still wants a number for a ticket of the tracker', async () => {
    // ARRANGE
    const argv = ['triage', 'REQ-3'];
    // ACT
    const actual = await inProject({ argv });
    // ASSERT
    expect([actual.code, actual.err.includes('a ticket is a number such as 12, not "REQ-3"')]).toEqual([2, true]);
  });
});
