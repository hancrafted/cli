import { describe, expect, it } from 'vitest';
import { markedComment } from '../ticket/triage-comment.pure.ts';
import { commentText } from './comment.pure.ts';

const MOST_CHARACTERS = 65_536;

type Given = Parameters<typeof commentText>[0];

function givenWith(count: number, texts: { readonly reason: string; readonly quote: string }): Given {
  const choices = Array.from({ length: count }, (_, index) => ({ value: `value${index}`, ...texts }));
  const labels = choices.map(({ value }) => value);
  return {
    proposal: { fields: { type: choices } },
    plan: { add: [], fields: [{ field: 'type', proposed: labels, kept: [], state: 'shown' }] },
    labels: [],
    blocked: false,
    reasonsMayBePublished: true,
    leftOutComments: 0,
    agent: 'copilot',
    model: null,
    names: { homes: ['/Users/octo'], host: 'octo-mac', user: 'octo' },
  };
}

const offeredWith = (script: string): NonNullable<Given['offered']> => ({
  finding: {
    evidence: { check: { script, covers: 'c' }, revert: { easy: true, reason: 'r' } },
    check: { result: 'solved', exitCode: 10, output: 'o'.repeat(3000), reasons: [] },
    gone: { result: 'none', reasons: [] },
    ...{ conclusion: 'solved', unmet: [], state: 'done', commit: 'c0ffee' },
  },
  move: { kind: 'move', to: 'done', guard: 'solved' },
  publishable: true,
  repository: 'octocat/tools',
});

describe('success cases', () => {
  it('cuts no reason of a comment that GitHub accepts', () => {
    // ARRANGE
    const reason = 'r'.repeat(900);
    // ACT
    const { text: actual } = commentText(givenWith(10, { reason, quote: 'q' }));
    // ASSERT
    expect(actual).toContain(reason);
    expect(actual).not.toContain('is cut');
  });
});

describe('failure cases', () => {
  it.each([
    ['long reasons', 40, { reason: 'r'.repeat(2000), quote: 'q'.repeat(900) }],
    ['reasons of backticks, which need the longest fences', 30, { reason: '`'.repeat(1000), quote: 'q' }],
  ])('cuts %s until GitHub accepts the comment, keeps the quotes and says so', (_name, count, texts) => {
    // ARRANGE
    const given = givenWith(count, texts);
    // ACT
    const { text: actual } = commentText(given);
    // ASSERT
    expect(markedComment(actual).length).toBeLessThanOrEqual(MOST_CHARACTERS);
    expect(actual).toContain('This comment is cut, because GitHub takes no comment of more than 65,536 characters.');
    expect(actual.split(`- quote: \` ${texts.quote} \``)).toHaveLength(count + 1);
  });
});

describe('edge cases', () => {
  it('cuts reasons before output, and never a script, which it replaces when it does not fit whole', () => {
    // ARRANGE
    const texts = { reason: 'r'.repeat(900), quote: 'q' };
    const some = commentText({ ...givenWith(25, texts), offered: offeredWith('s'.repeat(40_000)) });
    const more = commentText({ ...givenWith(1, texts), offered: offeredWith('s'.repeat(64_000)) });
    const most = commentText({ ...givenWith(1, texts), offered: offeredWith('s'.repeat(65_000)) });
    // ACT
    const actual = [some, more, most].map(({ text, gap }) => [
      ...[text.includes(texts.reason), text.includes('o'.repeat(2000)), /s{40000}/.test(text), gap],
    ]);
    // ASSERT
    expect(actual).toEqual([
      [false, true, true, undefined],
      [false, false, true, undefined],
      [false, false, false, 'a script does not fit into the comment'],
    ]);
    expect(most.text).toContain('> script: too long to show, see the record\n');
  });

  it('counts the hidden marker, so a text of exactly the limit is cut', () => {
    // ARRANGE
    const given = { ...givenWith(68, { reason: 'r'.repeat(880), quote: 'q' }), model: 'm' };
    const missing = MOST_CHARACTERS - commentText(given).text.length;
    // ACT
    const { text: actual } = commentText({ ...given, model: 'm'.repeat(1 + missing) });
    // ASSERT
    expect(missing).toBeGreaterThan(0);
    expect(missing).toBeLessThan(1000);
    expect(markedComment(actual).length).toBeLessThanOrEqual(MOST_CHARACTERS);
  });

  it('keeps the name of the model inside a code span', () => {
    // ARRANGE
    const given = { ...givenWith(1, { reason: 'r', quote: 'q' }), model: '@octocat #1' };
    // ACT
    const { text: actual } = commentText(given);
    // ASSERT
    expect(actual).toContain(', model ` @octocat #1 `.');
  });

  it('cuts the quotes too when the reasons are not enough', () => {
    // ARRANGE
    const given = givenWith(100, { reason: 'r'.repeat(1000), quote: 'q'.repeat(1000) });
    // ACT
    const { text: actual } = commentText(given);
    // ASSERT
    expect(markedComment(actual).length).toBeLessThanOrEqual(MOST_CHARACTERS);
  });
});
