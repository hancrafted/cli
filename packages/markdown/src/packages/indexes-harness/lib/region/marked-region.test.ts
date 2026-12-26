import { describe, expect, it } from 'vitest';
import { newIndex, withRegion } from './marked-region.pure.ts';

const START = '<!-- indexes:start -->';
const END = '<!-- indexes:end -->';
const ENTRY = '- [A](a.md)';

describe('success cases', () => {
  it('creates a file with both markers and a blank line inside each', () => {
    // ARRANGE
    const expected = `${START}\n\n${ENTRY}\n\n${END}\n`;
    // ACT
    const actual = newIndex([ENTRY]);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('writes a list that writing again leaves unchanged', () => {
    // ARRANGE
    const text = newIndex([ENTRY]);
    // ACT
    const actual = withRegion(text, [ENTRY]);
    // ASSERT
    expect(actual).toEqual({ kind: 'replaced', text });
  });

  it.each([
    { what: 'a byte order mark', above: '\uFEFF', below: '' },
    { what: 'frontmatter that shows a marker', above: `---\ntitle: "${START}"\n---\n`, below: '' },
    { what: 'a paragraph with no blank line', above: 'text\n', below: 'more' },
    { what: 'a list, a table and a quote', above: '- a\n\n  b\n\n| a |\n| - |\n| b |\n\n> q\n\n', below: '\n1. x\n' },
    { what: 'markers inside a fence', above: `~~~md\n${START}\n${END}\n~~~\n`, below: `\n    ${END}\n` },
    { what: 'other comments beside it', above: '<!-- a -->\n', below: '<!-- b\n\nc -->\n' },
    { what: 'lone carriage returns', above: 'one\rtwo\r\r', below: 'three\r' },
  ])('keeps $what', ({ above, below }) => {
    // ARRANGE
    const text = `${above}${START}\nold\n${END}\n${below}`;
    // ACT
    const actual = withRegion(text, [ENTRY]);
    // ASSERT
    expect(actual).toEqual({ kind: 'replaced', text: `${above}${START}\n\n${ENTRY}\n\n${END}\n${below}` });
  });
});

describe('failure cases', () => {
  it.each([
    { what: 'a marker with text after it', text: `${START} text\n\n${END}\n`, seen: END },
    { what: 'a marker inside a list item', text: `- a\n\n  ${START}\n\n${END}\n`, seen: END },
    { what: 'a marker with other spacing', text: `<!--indexes:start-->\n\n${END}\n`, seen: END },
    { what: 'an empty file', text: '', seen: 'neither' },
  ])('refuses $what', ({ text, seen }) => {
    // ARRANGE
    const found = `and has ${seen};`;
    // ACT
    const actual = withRegion(text, [ENTRY]);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', cause: expect.stringContaining(found) });
  });

  it('refuses frontmatter that is never closed', () => {
    // ARRANGE
    const text = `---\ntitle: A\n${START}\n${END}\n`;
    // ACT
    const actual = withRegion(text, [ENTRY]);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', cause: 'its frontmatter is never closed' });
  });
});

describe('edge cases', () => {
  it('leaves one blank line for a folder with nothing to list', () => {
    // ARRANGE
    const expected = `${START}\n\n${END}\n`;
    // ACT
    const actual = newIndex([]);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('accepts indented markers with trailing spaces and keeps their lines', () => {
    // ARRANGE
    const text = `  ${START}  \n   ${END} `;
    // ACT
    const actual = withRegion(text, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'replaced', text: `  ${START}  \n\n   ${END} ` });
  });
});
