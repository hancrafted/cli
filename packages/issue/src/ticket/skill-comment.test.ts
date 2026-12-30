import { describe, expect, it } from 'vitest';
import { skillMarkOf } from './skill-comment.pure.ts';

const mark = (labels: unknown): string => `<!-- hancrafted skill triage-ticket ${JSON.stringify(labels)} -->`;

const LABELS = { set: ['bug', 'domain:slots'], removed: ['feature'] };

describe('success cases', () => {
  it.each([
    ['and nothing else', mark(LABELS)],
    ['before the text of the comment', `${mark(LABELS)}\n**Labels**: bug`],
    ['with the line end of the web page of GitHub', `${mark(LABELS)}\r\n**Labels**: bug`],
  ])('reads the labels of a comment with the mark %s', (_name, text) => {
    // ARRANGE
    const expected = LABELS;
    // ACT
    const actual = skillMarkOf(text);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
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

describe('edge cases', () => {
  it.each([
    ['without a mark', 'bug, I think'],
    ['that quotes a mark', `> ${mark(LABELS)}`],
    ['with a mark that is not at its start', `I agree.\n${mark(LABELS)}`],
    ['of `hancrafted issue triage`', `<!-- hancrafted issue triage -->\n${mark(LABELS)}`],
  ])('finds no mark in a comment %s', (_name, text) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = skillMarkOf(text);
    // ASSERT
    expect(actual).toBe(expected);
  });
});
