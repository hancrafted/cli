import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { labelSetOf } from './label-set-content.ts';
import type { History } from './label-set.ts';

const SET_FILE = 'evals/issue/labels/set.json';

const SET_HASH = 'b7c7a3b9d36691dd62aec5b8bac0359b350ac475ea20cd105bd3e85b34f54530';

const NOT_BY_HAND = `${SET_FILE} is generated: change the script, run npm run gen:label-set, then write its new hash here`;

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
  it('draws 40 of the pool', () => {
    // ARRANGE
    const history = historyWith(45);
    // ACT
    const { pool, set } = labelSetOf([history]);
    // ASSERT
    expect([pool.length, set.cases.length]).toEqual([45, 40]);
  });

  it('holds the set that the script wrote', () => {
    // ARRANGE
    const expected = SET_HASH;
    // ACT
    const actual = createHash('sha256').update(readFileSync(SET_FILE)).digest('hex');
    // ASSERT
    expect(actual, NOT_BY_HAND).toBe(expected);
  });
});

describe('failure cases', () => {
  it('refuses a history with too few tickets', () => {
    // ARRANGE
    const history = historyWith(39);
    // ACT
    const actual = () => labelSetOf([history]);
    // ASSERT
    expect(actual).toThrow('the pool holds 39 tickets, fewer than 40');
  });
});

describe('edge cases', () => {
  it('leaves out the tickets that people saw while the labels were written', () => {
    // ARRANGE
    const history = historyWith(45);
    const seen = historyWith(1);
    const issue = { ...seen.issues[0], number: 98 } as History['issues'][number];
    const commit = { sha: 'a', message: 'fix: a\n\nSource: #98', files: [], skills: [] };
    // ACT
    const { pool } = labelSetOf([
      { ...history, issues: [...history.issues, issue], commits: [...history.commits, commit] },
    ]);
    // ASSERT
    expect(pool.map((each) => each.key)).not.toContain('skills#98');
    expect(pool).toHaveLength(45);
  });
});
