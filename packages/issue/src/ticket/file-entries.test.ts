import { describe, expect, it } from 'vitest';
import { ghTicket } from '../fixtures/triage-fixtures.pure.ts';
import { fileEntries } from './file-entries.pure.ts';

const mapping = { id: 'ref', title: 'subject', body: 'text' };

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
  labels: [],
  open: true,
  author: '',
  updatedAt: '',
  comments: [],
  ownComments: { count: 0 },
};

const ALL_NAMES = { ...mapping, labels: 'tags', comments: 'notes' };

const FULL = request({ ref: 'FULL', tags: [], notes: [] });

describe('success cases', () => {
  it('reads a ticket by the names of the project, with what is not named empty', () => {
    // ARRANGE
    const document = [request()];
    // ACT
    const entries = fileEntries(document, mapping);
    // ASSERT
    expect(entries).toEqual([{ id: 'REQ-17', ticket: READ }]);
  });

  it('reads every value that the config names, and a number as an id', () => {
    // ARRANGE
    const notes = ['one', { text: 'two' }, { body: 'three', by: 'x' }];
    const document = [request({ ref: 4, tags: ['old', { name: 'cold', colour: 'blue' }], status: 'closed', notes })];
    const comments = ['one', 'two', 'three'].map((text) => ({ author: '', writtenAt: '', text }));
    const labels = ['old', 'cold'];
    // ACT
    const entries = fileEntries(document, ALL_NAMES);
    // ASSERT
    expect(entries).toEqual([{ id: '4', ticket: { ...READ, id: '4', labels, sentLabels: labels, comments } }]);
  });

  it('reads the array that gh prints when the config names no values', () => {
    // ARRANGE
    const document = [ghTicket()];
    // ACT
    const entries = fileEntries(document, undefined);
    // ASSERT
    expect(entries.map((entry) => [entry.id, 'ticket' in entry])).toEqual([['12', true]]);
  });
});

describe('failure cases', () => {
  it.each([
    ['has no title', { subject: undefined }, 'subject: must be a text that is not empty'],
    ['has a body that is no text', { text: 3 }, 'text: must be a text'],
    [
      'has a comment without a text',
      { notes: [{ by: 'x' }] },
      'notes: each comment must be a text or hold "text" or "body"',
    ],
    ['has tags that are no list', { tags: 'old' }, 'tags: must be a list of texts or of objects with "name"'],
    ['has a tag without a name', { tags: [{ id: 1 }] }, 'tags: must be a list of texts or of objects with "name"'],
  ])('keeps a ticket that %s, with the problem', (_name, changes, problem) => {
    // ARRANGE
    const document = [FULL, request(changes)];
    // ACT
    const entries = fileEntries(document, ALL_NAMES);
    // ASSERT
    expect(entries[1]).toMatchObject({ id: 'REQ-17', problem });
  });

  it.each([
    ['no id', { ref: undefined }],
    ['a blank id', { ref: ' ' }],
    ['an id with a control character', { ref: 'a\u001bb' }],
  ])('refuses the file for a ticket with %s, which no row could name', (_name, changes) => {
    // ARRANGE
    const document = [request(), request(changes)];
    // ACT
    const read = () => fileEntries(document, mapping);
    // ASSERT
    expect(read).toThrow('ticket 2 of the file: "ref" must be a text without control characters, or a number');
  });

  it('refuses each name of the config that no ticket of the file has, with its path', () => {
    // ARRANGE
    const document = [request()];
    const problem =
      'ticketFile.body: no ticket of the file has the key "txt"; ticketFile.comments: no ticket of the file has the key "note"';
    // ACT
    const read = () => fileEntries(document, { ...mapping, body: 'txt', comments: 'note' });
    // ASSERT
    expect(read).toThrow(problem);
  });

  it('refuses the file for two tickets of the same id', () => {
    // ARRANGE
    const document = [request({ ref: '4' }), request({ ref: 4 })];
    // ACT
    const read = () => fileEntries(document, mapping);
    // ASSERT
    expect(read).toThrow('the file holds two tickets with the id "4"');
  });
});

describe('edge cases', () => {
  it('keeps a ticket of gh that lacks its comments, with the problem', () => {
    // ARRANGE
    const document = [ghTicket({ comments: undefined })];
    const { title } = ghTicket();
    // ACT
    const entries = fileEntries(document, undefined);
    // ASSERT
    expect(entries).toEqual([{ id: '12', title, problem: 'cannot read ticket 12: comments: must be a list' }]);
  });

  it('keeps the title of a ticket whose body cannot be read', () => {
    // ARRANGE
    const document = [request({ text: 3 })];
    // ACT
    const entries = fileEntries(document, mapping);
    // ASSERT
    expect(entries).toEqual([{ id: 'REQ-17', title: 'Cold case', problem: 'text: must be a text' }]);
  });

  it('treats a named value that a ticket leaves out as empty', () => {
    // ARRANGE
    const document = [FULL, request()];
    // ACT
    const entries = fileEntries(document, ALL_NAMES);
    // ASSERT
    expect(entries[1]).toEqual({ id: 'REQ-17', ticket: { ...READ, sentLabels: [] } });
  });
});
