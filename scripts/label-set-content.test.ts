import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { labelSetsOf } from './label-set-content.ts';
import type { History } from './label-set.ts';

const SEEN = 'evals/issue/labels-seen/set.json';

const UNSEEN = 'evals/issue/labels/set.json';

const SET_HASHES = [
  [SEEN, 'b7c7a3b9d36691dd62aec5b8bac0359b350ac475ea20cd105bd3e85b34f54530'],
  [UNSEEN, '64b54202b0ddebd45a43cbf114fca0e3eb28240038e3cf46bc65ef6f20f6b426'],
] as const;

const NOT_BY_HAND = 'it is generated: change the script, run npm run gen:label-set, then write its new hash here';

interface StoredSet {
  readonly cases: readonly { readonly source: { readonly url: string } }[];
}

const ticketsIn = (set: StoredSet): readonly string[] => set.cases.map(({ source }) => source.url);

const FIRST_NUMBER = 1_000;

function historyWith(count: number): History {
  const numbers = Array.from({ length: count }, (_, index) => FIRST_NUMBER + index);
  return {
    repo: 'skills',
    issues: numbers.map((number) => ({
      number,
      title: `Ticket ${number}`,
      body: 'x'.repeat(200),
      state: 'CLOSED',
      url: `https://github.com/hancrafted/skills/issues/${number}`,
      closedAt: '2026-12-01T00:00:00Z',
    })),
    commits: numbers.map((number) => ({
      sha: String(number),
      message: `fix: a\n\nSource: https://github.com/hancrafted/skills/issues/${number}`,
      files: [],
      skills: [],
    })),
  };
}

describe('success cases', () => {
  it('draws two sets of 40 that share no ticket', () => {
    // ARRANGE
    const history = historyWith(85);
    // ACT
    const { pool, rest, sets } = labelSetsOf([history]);
    const tickets = Object.values(sets).flatMap(ticketsIn);
    // ASSERT
    expect([pool.length, rest.length, tickets.length, new Set(tickets).size]).toEqual([85, 45, 80, 80]);
  });

  it.each(SET_HASHES)('holds %s as the script wrote it', (file, expected) => {
    // ARRANGE
    const content = readFileSync(file);
    // ACT
    const actual = createHash('sha256').update(content).digest('hex');
    // ASSERT
    expect(actual, `${file}: ${NOT_BY_HAND}`).toBe(expected);
  });

  it('holds no ticket in both stored sets', () => {
    // ARRANGE
    const [seen, unseen] = [SEEN, UNSEEN].map((file) => ticketsIn(JSON.parse(readFileSync(file, 'utf8')) as StoredSet));
    // ACT
    const actual = unseen?.filter((ticket) => seen?.includes(ticket));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('refuses a history with too few tickets', () => {
    // ARRANGE
    const history = historyWith(79);
    // ACT
    const actual = () => labelSetsOf([history]);
    // ASSERT
    expect(actual).toThrow('the pool holds 39 tickets, fewer than 40');
  });
});

describe('edge cases', () => {
  it('leaves out the tickets that people saw while the labels were written', () => {
    // ARRANGE
    const history = historyWith(80);
    const seen = historyWith(1);
    const issue = { ...seen.issues[0], number: 98 } as History['issues'][number];
    const commit = { sha: 'a', message: 'fix: a\n\nSource: #98', files: [], skills: [] };
    // ACT
    const { pool } = labelSetsOf([
      { ...history, issues: [...history.issues, issue], commits: [...history.commits, commit] },
    ]);
    // ASSERT
    expect(pool.map((each) => each.key)).not.toContain('skills#98');
    expect(pool).toHaveLength(80);
  });
});
