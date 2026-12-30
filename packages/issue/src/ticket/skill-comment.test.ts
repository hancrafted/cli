import { describe, expect, it } from 'vitest';
import { isCommentOfTheSkill, skillMarkOf } from './skill-comment.pure.ts';

const mark = (labels: unknown): string => `<!-- hancrafted skill triage-ticket ${JSON.stringify(labels)} -->`;

const VISIBLE_LINE = '**Triage by the skill `triage-ticket`**, approved by the user.';

const LABELS = { set: ['bug', 'domain:slots'], removed: ['feature'] };

describe('success cases', () => {
  it.each([
    ['and nothing else', mark(LABELS)],
    ['before the text of the comment', `${mark(LABELS)}\n**Labels**: bug`],
    ['with the line end of the web page of GitHub', `${mark(LABELS)}\r\n**Labels**: bug`],
    ['behind empty lines and spaces', `\r\n \t\n  ${mark(LABELS)}\n${VISIBLE_LINE}`],
    ['behind a byte order mark', `\uFEFF${mark(LABELS)}\n${VISIBLE_LINE}`],
    [
      'that names its labels with white space around them',
      mark({ set: [' bug', 'domain:slots\t'], removed: ['feature '] }),
    ],
  ])('reads the labels of a comment with the mark %s', (_name, text) => {
    // ARRANGE
    const expected = LABELS;
    // ACT
    const actual = skillMarkOf(text);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

const COMMENTS_WITH_A_MARK_THAT_IS_SLIGHTLY_OFF: readonly [string, string][] = [
  ['in a code block', `\`\`\`text\n${mark(LABELS)}\n\`\`\`\n${VISIBLE_LINE}`],
  ['below a heading', `## Triage\n${mark(LABELS)}`],
  ['in a quote', `> ${mark(LABELS)}`],
  ['without the space behind the opening', mark(LABELS).replace('<!-- ', '<!--')],
  ['with two spaces between its words', mark(LABELS).replace('skill triage', 'skill  triage')],
  ['with a line end between its words', mark(LABELS).replace('skill triage', 'skill\ntriage')],
  ['with another mark below it', `${mark(LABELS)}\n${VISIBLE_LINE}\n${mark({ set: ['performance'], removed: [] })}`],
  ['in capitals', mark(LABELS).replace('hancrafted skill', 'Hancrafted Skill')],
  ['whose JSON has several lines', `<!-- hancrafted skill triage-ticket ${JSON.stringify(LABELS, null, 2)} -->`],
  ['that names no label at all', mark({ set: [], removed: [] })],
  ['that names a blank label', mark({ set: ['bug', ' '], removed: [] })],
  ['of which only the visible line is left', `The labels are set.\n${VISIBLE_LINE}`],
  ['of which only the visible line without backticks is left', 'Triage by the skill triage-ticket, approved.'],
  ['in a comment of `hancrafted issue triage`', `<!-- hancrafted issue triage -->\n${mark(LABELS)}`],
];

const MEGABYTE = 1_048_576;

const START = '<!-- hancrafted skill triage-ticket ';

const MEGABYTES_OF: readonly [string, string][] = [
  ['openings', '<!--'],
  ['openings with spaces', `<!--${' '.repeat(1000)}`],
  ['starts of a mark', START],
  ['starts of the visible line', `Triage${' '.repeat(1000)}by the skill `],
  ['ends of a mark', `} -->${' '.repeat(1000)}`],
  ['open brackets', '['],
];

describe('failure cases', () => {
  it.each(COMMENTS_WITH_A_MARK_THAT_IS_SLIGHTLY_OFF)(
    'calls a mark %s unreadable instead of overlooking it',
    (_name, text) => {
      // ARRANGE
      const expected = 'unreadable';
      // ACT
      const actual = skillMarkOf(text);
      // ASSERT
      expect(actual).toBe(expected);
    },
  );

  it.each(MEGABYTES_OF)('reads a megabyte of %s behind the start of a mark in one pass', (_name, piece) => {
    // ARRANGE
    const text = `${START}{${piece.repeat(MEGABYTE / piece.length)}x`;
    // ACT
    const actual = [skillMarkOf(text), skillMarkOf(text.slice(1))];
    // ASSERT
    expect(actual[0]).toBe('unreadable');
  });

  it('reads a megabyte of white space before the text of a person in one pass', () => {
    // ARRANGE
    const text = `${' '.repeat(MEGABYTE)}bug, I think`;
    // ACT
    const actual = [skillMarkOf(text), isCommentOfTheSkill(text)];
    // ASSERT
    expect(actual).toEqual([undefined, false]);
  });

  it.each([
    ['no labels', '<!-- hancrafted skill triage-ticket -->'],
    ['half an object', '<!-- hancrafted skill triage-ticket {"set":["bug" -->'],
    ['a missing list', mark({ set: ['bug'] })],
    ['a label that is no text', mark({ set: [1], removed: [] })],
    ['a key that nobody knows', mark({ ...LABELS, more: true })],
    ['text behind it on the same line', `${mark(LABELS)} bug`],
  ])('calls a mark with %s unreadable instead of overlooking it', (_name, text) => {
    // ARRANGE
    const expected = 'unreadable';
    // ACT
    const actual = skillMarkOf(text);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

const BEGINS_LIKE_THE_SKILL: readonly [string, string, boolean][] = [
  ['a mark', `${mark(LABELS)}\n${VISIBLE_LINE}`, true],
  ['a mark that nobody can read', '\n<!--hancrafted skill  triage-ticket', true],
  ['the visible line', VISIBLE_LINE, true],
  ['a sentence about the skill', 'I disagree with the triage by the skill `triage-ticket`: it is a wish.', false],
  ['a quoted mark', `> ${mark(LABELS)}\n\nThis is wrong.`, false],
];

describe('edge cases', () => {
  it.each([
    ['without a mark', 'bug, I think'],
    ['that names the skill', 'I ran triage-ticket on it, and the skill triage-ticket said bug.'],
    ['of `hancrafted issue triage`', '<!-- hancrafted issue triage -->\n**type**: bug'],
  ])('finds no mark in a comment %s', (_name, text) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = skillMarkOf(text);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each(BEGINS_LIKE_THE_SKILL)(
    'tells whether a comment is one of the skill when it begins with %s',
    (_name, text, expected) => {
      // ARRANGE
      const comment = text;
      // ACT
      const actual = isCommentOfTheSkill(comment);
      // ASSERT
      expect(actual).toBe(expected);
    },
  );
});
