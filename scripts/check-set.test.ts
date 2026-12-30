import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkSetOf, type TicketList, type TicketRow } from './check-set.ts';

const LIST_FILE = 'evals/issue/checks/tickets.json';

const SET_FILE = 'evals/issue/checks/set.json';

const BUGS = [40, 175, 176, 188, 193].map(
  (ticket) => `https://github.com/hancrafted/markdown-harness/issues/${ticket}`,
);

interface StoredCase {
  readonly id: string;
  readonly bug: boolean;
  readonly seen: boolean;
  readonly ticket: { readonly title: string; readonly body: string };
  readonly source: { readonly url: string };
}

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8')) as unknown;

const list = () => json(LIST_FILE) as TicketList;

const set = () => json(SET_FILE) as { readonly cases: readonly StoredCase[] };

const urlOf = ({ repository, ticket }: TicketRow) => `https://github.com/hancrafted/${repository}/issues/${ticket}`;

const row = (ticket: number): TicketRow => ({
  repository: 'a',
  ticket,
  before: 'b',
  after: 'c',
  bug: false,
  seen: false,
});

const made = (cases: readonly TicketRow[]) =>
  checkSetOf({ notes: [], prepare: {}, bars: { bugs: 1, unconfirmed: 0 }, cases }, ({ ticket }) => ({
    title: `title ${ticket}`,
    body: 'body',
    url: `url ${ticket}`,
  }));

describe('success cases', () => {
  it('holds the cases of the list, with the text that each stored case has', () => {
    // ARRANGE
    const stored = set();
    const texts = new Map(stored.cases.map(({ ticket, source }) => [source.url, { ...ticket, url: source.url }]));
    // ACT
    const actual = checkSetOf(list(), (each) => texts.get(urlOf(each)) ?? { title: '', body: '', url: '' });
    // ASSERT
    expect(actual).toEqual(stored);
  });

  it('marks the 15 cases that were seen while the prompt was developed, all 5 bugs among them', () => {
    // ARRANGE
    const { cases } = set();
    // ACT
    const seen = cases.filter((each) => each.seen);
    // ASSERT
    expect([seen.length, seen.filter(({ bug }) => bug).length]).toEqual([15, 5]);
  });

  it('holds 36 cases, and the 5 bugs that the design names', () => {
    // ARRANGE
    const expected = BUGS;
    // ACT
    const { cases } = set();
    const bugs = cases.filter(({ bug }) => bug).map(({ source }) => source.url);
    // ASSERT
    expect([cases.length, bugs.toSorted()]).toEqual([36, expected.toSorted()]);
  });
});

describe('failure cases', () => {
  it('names no case after the number of its ticket', () => {
    // ARRANGE
    const rows = [row(214), row(3)];
    // ACT
    const actual = made(rows).cases.map(({ id }) => id);
    // ASSERT
    expect(actual).toEqual(['case-01', 'case-02']);
  });
});

describe('edge cases', () => {
  it('gives the same set for the same list in another order', () => {
    // ARRANGE
    const rows = [row(2), row(10), row(1)];
    // ACT
    const actual = made(rows);
    // ASSERT
    expect(actual).toEqual(made(rows.toReversed()));
  });
});
