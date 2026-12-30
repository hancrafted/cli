import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { changesSince } from './changes.pure.ts';

const config = configDocument() as unknown as TriageConfig;

const changed = (change: Partial<Ticket>) => changesSince(waitingTicket(), waitingTicket(change), config);

const comment = { author: 'hubot', writtenAt: '2026-12-02T00:00:00Z', text: 'edited' };

describe('success cases', () => {
  it('finds nothing in the same ticket, also with its labels in another order and case', () => {
    // ARRANGE
    const before = waitingTicket({ labels: ['needs-triage', 'help'] });
    const after = waitingTicket({ labels: ['Help', 'needs-triage'], updatedAt: '2026-12-09T00:00:00Z' });
    // ACT
    const actual = changesSince(before, after, config);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each<readonly [Partial<Ticket>, readonly string[]]>([
    [{ open: false }, ['it was closed']],
    [{ labels: [] }, ['it is not waiting any more', 'its labels changed']],
    [{ title: 'other' }, ['its title changed']],
    [{ body: 'other' }, ['its body changed']],
    [{ labels: ['needs-triage', 'bug'] }, ['its labels changed']],
    [{ comments: [] }, ['its comments changed']],
    [{ comments: [comment] }, ['its comments changed']],
  ])('names what changed for %j', (change, expected) => {
    // ARRANGE
    const later = change;
    // ACT
    const actual = changed(later);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('lists every change', () => {
    // ARRANGE
    const expected = ['it was closed', 'its title changed'];
    // ACT
    const actual = changed({ open: false, title: 'other' });
    // ASSERT
    expect(actual).toEqual(expected);
  });
});
