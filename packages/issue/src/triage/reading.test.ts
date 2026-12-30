import { describe, expect, it } from 'vitest';
import { waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { readingFor } from './reading.pure.ts';

const by = (author: string) => ({ author, writtenAt: '2026-12-02T00:00:00Z', text: `by ${author}` });

const ticket = waitingTicket({ author: 'owner', comments: [by('owner'), by('stranger'), by('colleague')] });

describe('success cases', () => {
  it('sends the comments of the people who may write, and lets the reasons be published', () => {
    // ARRANGE
    const writers = ['owner', 'colleague'];
    // ACT
    const actual = readingFor(ticket, writers);
    // ASSERT
    expect(actual.sent.comments.map(({ text }) => text)).toEqual(['by owner', 'by colleague']);
    expect(actual).toMatchObject({ ticket, leftOutComments: 1, reasonsMayBePublished: true });
  });
});

describe('failure cases', () => {
  it('lets no reason be published when the ticket itself is by a stranger', () => {
    // ARRANGE
    const writers = ['stranger', 'colleague'];
    // ACT
    const actual = readingFor(ticket, writers);
    // ASSERT
    expect(actual).toMatchObject({ leftOutComments: 1, reasonsMayBePublished: false });
  });
});

describe('edge cases', () => {
  it('takes a deleted author for a stranger', () => {
    // ARRANGE
    const deleted = waitingTicket({ author: '', comments: [by('')] });
    // ACT
    const actual = readingFor(deleted, ['owner']);
    // ASSERT
    expect(actual).toMatchObject({ leftOutComments: 1, reasonsMayBePublished: false });
  });
});
