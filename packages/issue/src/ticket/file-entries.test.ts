import { describe, expect, it } from 'vitest';
import { ghTicket } from '../fixtures/triage-fixtures.pure.ts';
import { fileEntries } from './file-entries.pure.ts';

const mapping = { id: 'ref', title: 'subject', body: 'text' };

const own = { mapping, waitingLabel: 'new' };

const request = (changes: object = {}) => ({
  ref: 'REQ-17',
  subject: 'Cold case',
  body: 'x',
  text: 'It is warm.',
  ...changes,
});

const READ = {
  id: 'REQ-17',
  title: 'Cold case',
  body: 'It is warm.',
  labels: ['new'],
  open: true,
  author: '',
  updatedAt: '',
  comments: [],
  ownComments: { count: 0 },
};

const ALL_NAMES = { ...mapping, labels: 'tags', state: 'status', author: 'by', updatedAt: 'at', comments: 'notes' };

describe('success cases', () => {
  it('reads a ticket by the names of the project, with what is not named empty, open and waiting', () => {
    // ARRANGE
    const document = [request()];
    // ACT
    const entries = fileEntries(document, own);
    // ASSERT
    expect(entries).toEqual([{ id: 'REQ-17', ticket: READ }]);
  });

  it('reads every value that the config names, and a number as an id', () => {
    // ARRANGE
    const document = [
      request({ ref: 4, tags: ['old'], status: 'closed', by: 'Kim', at: 'monday', notes: ['one', { text: 'two' }] }),
    ];
    const comments = ['one', 'two'].map((text) => ({ author: '', writtenAt: '', text }));
    // ACT
    const entries = fileEntries(document, { ...own, mapping: ALL_NAMES });
    // ASSERT
    expect(entries).toEqual([
      {
        id: '4',
        ticket: { ...READ, id: '4', labels: ['old'], open: false, author: 'Kim', updatedAt: 'monday', comments },
      },
    ]);
  });

  it('reads the array that gh prints when the config names no values', () => {
    // ARRANGE
    const document = [ghTicket()];
    // ACT
    const entries = fileEntries(document, { waitingLabel: 'new' });
    // ASSERT
    expect(entries.map((entry) => [entry.id, 'ticket' in entry])).toEqual([['12', true]]);
  });
});

describe('failure cases', () => {
  it.each([
    ['has no title', { subject: undefined }, 'subject: must be a text that is not empty'],
    ['has a body that is no text', { text: 3 }, 'text: must be a text'],
    ['has a comment without a text', { notes: [{ by: 'x' }] }, 'notes: each comment must be a text or hold "text"'],
    ['has tags that are no list of texts', { tags: 'old' }, 'tags: must be a list of texts'],
    ['has a state that is no text', { status: 1 }, 'status: must be a text'],
  ])('keeps a ticket that %s, with the problem', (_name, changes, problem) => {
    // ARRANGE
    const document = [request(changes)];
    // ACT
    const entries = fileEntries(document, { ...own, mapping: ALL_NAMES });
    // ASSERT
    expect(entries).toEqual([{ id: 'REQ-17', problem }]);
  });

  it.each([
    ['no id', { ref: undefined }],
    ['a blank id', { ref: ' ' }],
    ['an id with a control character', { ref: 'a\u001bb' }],
  ])('refuses the file for a ticket with %s, which no row could name', (_name, changes) => {
    // ARRANGE
    const document = [request(), request(changes)];
    // ACT
    const read = () => fileEntries(document, own);
    // ASSERT
    expect(read).toThrow('ticket 2 of the file: "ref" must be a text without control characters, or a number');
  });

  it('refuses the file for two tickets of the same id', () => {
    // ARRANGE
    const document = [request({ ref: '4' }), request({ ref: 4 })];
    // ACT
    const read = () => fileEntries(document, own);
    // ASSERT
    expect(read).toThrow('the file holds two tickets with the id "4"');
  });
});

describe('edge cases', () => {
  it('keeps a ticket of gh that lacks its comments, with the problem', () => {
    // ARRANGE
    const document = [ghTicket({ comments: undefined })];
    // ACT
    const entries = fileEntries(document, { waitingLabel: 'new' });
    // ASSERT
    expect(entries).toEqual([{ id: '12', problem: 'cannot read ticket 12: comments: must be a list' }]);
  });

  it('treats a named value that a ticket leaves out as empty and open', () => {
    // ARRANGE
    const document = [request()];
    // ACT
    const entries = fileEntries(document, { ...own, mapping: ALL_NAMES });
    // ASSERT
    expect(entries).toEqual([{ id: 'REQ-17', ticket: { ...READ, labels: [] } }]);
  });
});
