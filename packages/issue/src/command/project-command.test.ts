import { describe, expect, it } from 'vitest';
import { projectConfig } from '../fixtures/project-fixtures.pure.ts';
import { ghTicket } from '../fixtures/triage-fixtures.pure.ts';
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
  it('starts no agent for a ticket that is not in the file', async () => {
    // ARRANGE
    const argv = one('REQ-9');
    // ACT
    const actual = await inProject({ argv });
    // ASSERT
    expect([actual.code, actual.out.includes('there is no ticket REQ-9'), actual.tasks.length]).toEqual([1, true, 0]);
  });

  it('starts no agent for a closed ticket of a file of gh', async () => {
    // ARRANGE
    const { ticketFile: _ticketFile, ...config } = projectConfig();
    const tickets = [ghTicket({ state: 'CLOSED' })];
    // ACT
    const actual = await inProject({ argv: one('12'), config, tickets });
    // ASSERT
    expect([actual.code, actual.out.includes('ticket 12 is closed'), actual.tasks.length]).toEqual([1, true, 0]);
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
