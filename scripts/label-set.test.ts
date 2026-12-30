import { describe, expect, it } from 'vitest';
import {
  caseOf,
  domainsOf,
  draw,
  parseLog,
  populationOf,
  ticketsNamed,
  typeOf,
  type Commit,
  type History,
  type IssueExport,
} from './label-set.ts';

const BODY = 'x'.repeat(200);

const issue = (number: number, changes: Partial<IssueExport> = {}): IssueExport => ({
  number,
  title: `Ticket ${number}`,
  body: BODY,
  state: 'CLOSED',
  url: `https://github.com/hancrafted/skills/issues/${number}`,
  closedAt: '2026-12-01T00:00:00Z',
  ...changes,
});

const source = (number: number) => `Source: https://github.com/hancrafted/skills/issues/${number}`;

const commit = (sha: string, message: string, files: Commit['files'] = []): Commit => ({
  sha,
  message,
  files,
  skills: ['commit', 'refine'],
});

const file = (path: string, lines: number) => ({ path, lines });

const exactly = (domain: string) => ({ must: [domain], may: [domain] });

const HISTORY: History = {
  repo: 'skills',
  issues: [
    issue(1),
    issue(2),
    issue(3),
    issue(4, { state: 'OPEN' }),
    issue(5, { body: 'x'.repeat(199) }),
    issue(6),
    issue(7, { closedAt: '2027-01-01T00:00:00Z' }),
  ],
  commits: [
    commit('b', `fix: two\n\n${source(1)}`, [file('evals/harness/run.ts', 10)]),
    commit('a', `feat(x): one\n\n${source(1)} | and a note`, [file('skills/commit/SKILL.md', 90)]),
    commit('c', `docs: two tickets\n\n${source(2)}\n${source(3)}`),
    commit('d', `fix: open\n\n${source(4)}`),
    commit('e', `fix: short body\n\n${source(5)}`),
    commit('f', 'docs: no trailer for #6'),
    commit('g', `fix: closed later\n\n${source(7)}`),
  ],
};

const RULES = { excluded: new Set<string>(), minimumBodyCharacters: 200, closedBefore: '2026-12-30T00:00:00Z' };

describe('success cases', () => {
  it('takes the closed tickets whose Source trailer names exactly this one ticket', () => {
    // ARRANGE
    const expected = ['skills#1'];
    // ACT
    const actual = populationOf([HISTORY], RULES);
    // ASSERT
    expect(actual.map((each) => each.key)).toEqual(expected);
  });

  it('counts a number that no ticket has, such as one of a pull request, for no ticket', () => {
    // ARRANGE
    const commits = [commit('a', `fix: one\n\n${source(1)}\n${source(999)}`)];
    // ACT
    const actual = populationOf([{ ...HISTORY, commits }], RULES);
    // ASSERT
    expect(actual.map((each) => each.key)).toEqual(['skills#1']);
  });

  it('makes a case from the commits of a ticket, with its number as the only name of the ticket', () => {
    // ARRANGE
    const [candidate] = populationOf([HISTORY], RULES) as [ReturnType<typeof populationOf>[number]];
    const expected = {
      id: 'case-03',
      ticket: { id: '3', title: 'Ticket 1', body: BODY, labels: ['needs-triage'], author: 'maintainer', comments: [] },
      expected: {
        type: { must: ['feature'], may: ['feature'] },
        domain: { must: ['skills'], may: ['skills'] },
      },
      source: { url: 'https://github.com/hancrafted/skills/issues/1', commits: ['a', 'b'] },
    };
    // ACT
    const actual = caseOf(candidate, 2);
    // ASSERT
    expect(actual).toMatchObject(expected);
  });

  it.each([
    [['feat: a', 'fix: b'], 'feature'],
    [['docs: a', 'fix(x)!: b'], 'bug'],
    [['refactor: a', 'chore: b'], 'maintenance'],
    [['no header'], 'maintenance'],
  ])('reads the type of %j as %s', (messages, expected) => {
    // ARRANGE
    const commits = messages.map((message) => commit('a', message));
    // ACT
    const actual = typeOf(commits);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('draws the same items for the same seed, each at most once', () => {
    // ARRANGE
    const pool = Array.from({ length: 50 }, (_, index) => index);
    // ACT
    const actual = draw(pool, 40, 7);
    // ASSERT
    expect(actual).toEqual(draw(pool, 40, 7));
    expect(new Set(actual).size).toBe(40);
    expect(actual).not.toEqual(draw(pool, 40, 8));
  });

  it('reads files, renames and binary files from the log of git', () => {
    // ARRANGE
    const raw = '\x1eabc\x1ffix: a\n\x1f\n3\t1\tskills/a.md\0-\t-\timage.png\x000\t2\t\0old.md\0evals/skills/b.md\0';
    const expected = [file('skills/a.md', 4), file('image.png', 0), file('evals/skills/b.md', 2)];
    // ACT
    const actual = parseLog(raw);
    // ASSERT
    expect(actual).toEqual([{ sha: 'abc', message: 'fix: a\n', files: expected }]);
  });
});

describe('failure cases', () => {
  it.each(['package-lock.json', 'a/skills-lock.json', 'pnpm-lock.yaml', 'bun.lockb', 'a/uv.lock'])(
    'counts no line of the lock file %s',
    (path) => {
      // ARRANGE
      const raw = `\x1eabc\x1ffix: a\n\x1f\n300\t100\t${path}\0`;
      // ACT
      const actual = parseLog(raw);
      // ASSERT
      expect(actual[0]?.files).toEqual([file(path, 0)]);
    },
  );

  it('leaves out the tickets that someone already saw', () => {
    // ARRANGE
    const rules = { ...RULES, excluded: new Set(['skills#1']) };
    // ACT
    const actual = populationOf([HISTORY], rules);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('refuses a pool that is too small', () => {
    // ARRANGE
    const pool = [1, 2];
    // ACT
    const actual = () => draw(pool, 3, 1);
    // ASSERT
    expect(actual).toThrow('the pool holds 2 tickets, fewer than 3');
  });

  it('reads no ticket from a sentence that names a trailer', () => {
    // ARRANGE
    const message = `docs: explain\n\nWrite ${source(2)}\n\n${source(1)}`;
    // ACT
    const actual = ticketsNamed('skills', message);
    // ASSERT
    expect([...actual]).toEqual(['skills#1']);
  });

  it('counts a ticket of another repository as a second ticket', () => {
    // ARRANGE
    const message = `${source(1)}\nSource: https://github.com/hancrafted/cli/issues/1`;
    // ACT
    const actual = ticketsNamed('skills', message);
    // ASSERT
    expect([...actual]).toEqual(['skills#1', 'cli#1']);
  });
});

describe('edge cases', () => {
  it.each([
    ['a domain with exactly 20%', [file('skills/a', 20), file('README.md', 80)], exactly('skills')],
    ['a domain below 20%', [file('skills/a', 19), file('README.md', 81)], exactly('none')],
    [
      'two domains',
      [file('skills/a', 70), file('evals/graders/b', 20), file('tests/c', 10)],
      { must: ['skills'], may: ['eval', 'skills'] },
    ],
    ['a second domain below 20%', [file('evals/skills/a', 81), file('evals/harness/b', 19)], exactly('skills')],
    [
      'the first of two domains with as many lines',
      [file('skills/a', 50), file('evals/harness/b', 50)],
      { must: ['eval'], may: ['eval', 'skills'] },
    ],
    ['no changed line', [file('skills/a', 0)], exactly('none')],
  ])('gives %s', (_what, files, expected) => {
    // ARRANGE
    const given = commit('a', 'fix: a', files);
    // ACT
    const actual = domainsOf('skills', [given]);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.each([
    ['src/packages/a.ts', ['markdown']],
    ['docs/vision/a.md', ['markdown']],
    ['skills/markdown-harness/SKILL.md', ['markdown']],
    ['package.json', ['none']],
    ['.github/workflows/ci.yml', ['none']],
    ['scripts/a.mjs', ['none']],
  ])('maps %s of markdown-harness to %j', (path, expected) => {
    // ARRANGE
    const given = commit('a', 'fix: a', [file(path, 1)]);
    // ACT
    const actual = domainsOf('markdown-harness', [given]);
    // ASSERT
    expect(actual.must).toEqual(expected);
  });

  it.each([
    ['skills/commit/SKILL.md', 'skills'],
    ['evals/skills/drive/cases.yaml', 'skills'],
    ['evals/refine/cases/a.ts', 'skills'],
    ['evals/drive/cases/a.ts', 'eval'],
    ['evals/harness/launcher.ts', 'eval'],
    ['evals/core/judge.ts', 'eval'],
    ['evals/agents/claude.ts', 'eval'],
    ['evals/runners/promptfoo/cli.ts', 'eval'],
    ['evals/fixtures/fake-cli/fake-cli.sh', 'eval'],
    ['evals/tracing/tracing.sh', 'eval'],
    ['evals/README.md', 'none'],
    ['package.json', 'none'],
  ])('maps %s of skills to %s when the commit holds the skills commit and refine', (path, expected) => {
    // ARRANGE
    const given = commit('a', 'fix: a', [file(path, 1)]);
    // ACT
    const actual = domainsOf('skills', [given]);
    // ASSERT
    expect(actual.must).toEqual([expected]);
  });

  it('reads the skills of each commit on its own', () => {
    // ARRANGE
    const files = [file('evals/refine/cases/a.ts', 50)];
    const given = [commit('a', 'fix: a', files), { ...commit('b', 'fix: b', files), skills: [] }];
    // ACT
    const actual = domainsOf('skills', given);
    // ASSERT
    expect(actual.may).toEqual(['eval', 'skills']);
  });
});
