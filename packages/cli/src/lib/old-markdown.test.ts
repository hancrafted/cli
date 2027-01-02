import { describe, expect, it } from 'vitest';

import { markdownFromOldFile } from './old-markdown.pure.ts';

describe('success cases', () => {
  it('gives every key of the old file its new name and keeps every other value', () => {
    // ARRANGE
    const old = {
      frontmatter: {
        assess: { stale: 'Ask first.' },
        rules: [
          {
            ruleId: 'notes',
            folders: ['docs/'],
            excludeFiles: [{ fileNames: ['a.md'] }],
            unknownKeys: 'forbidden',
            assess: { stale: 'Check it.' },
            fields: { tags: { itemMaxLength: 20 } },
          },
        ],
      },
      'body-structure': {
        rules: [
          {
            excludeFiles: [],
            types: ['note'],
            undefinedHeadings: 'forbid',
            headings: [{ level: 1, allowed: [{ title: 'A' }], headings: [{ allowed: [{ title: 'B' }] }] }],
          },
          { undefinedHeadings: 'allow' },
        ],
      },
      indexes: { descriptionSource: 'README.md', directories: { 'docs/': { entryFields: ['type'] } } },
    };
    const expected = {
      frontmatter: {
        staleInstruction: 'Ask first.',
        rules: [
          {
            ruleId: 'notes',
            folders: ['docs/'],
            exclude: [{ fileNames: ['a.md'] }],
            unknownFields: 'forbidden',
            staleInstruction: 'Check it.',
            fields: { tags: { maxItemLength: 20 } },
          },
        ],
      },
      bodyStructure: {
        rules: [
          {
            exclude: [],
            documentTypes: ['note'],
            unknownHeadings: 'forbidden',
            headings: [{ level: 1, allowed: [{ value: 'A' }], headings: [{ allowed: [{ value: 'B' }] }] }],
          },
          { unknownHeadings: 'allowed' },
        ],
      },
      indexes: { descriptionFile: 'README.md', folders: { 'docs/': { entryFields: ['type'] } } },
    };
    // ACT
    const actual = markdownFromOldFile(old);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('keeps a value that the old file refused one that the new file refuses too', () => {
    // ARRANGE
    const old = {
      frontmatter: { assess: { stale: 'x', other: 1 }, rules: 3, toString: 4 },
      'body-structure': { rules: [{ undefinedHeadings: 'forbidden' }] },
    };
    const expected = {
      frontmatter: { staleInstruction: { stale: 'x', other: 1 }, rules: 3, toString: 4 },
      bodyStructure: { rules: [{ unknownHeadings: 'forbid' }] },
    };
    // ACT
    const actual = markdownFromOldFile(old);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('takes an empty block of a rule as no sentence, and of the section as no key', () => {
    // ARRANGE
    const old = { frontmatter: { assess: {}, rules: [{ assess: {} }] } };
    const expected = { frontmatter: { rules: [{ staleInstruction: '' }] } };
    // ACT
    const actual = markdownFromOldFile(old);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});
