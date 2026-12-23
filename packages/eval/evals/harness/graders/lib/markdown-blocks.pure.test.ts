import { describe, expect, it } from 'vitest';
import { markdownBlocks } from './markdown-blocks.pure.ts';

describe('success cases', () => {
  it('reads a heading, a paragraph, a list item and a table row each as its own block', () => {
    // ARRANGE
    const text = '## Head\nBody.\n\n- one\n- two\n\n| a | b |\n| - | - |\n| c | d |\n';
    const blocks = ['Head', 'Body.', 'one', 'two', 'a | b', 'c | d'];

    // ACT
    const read = markdownBlocks(text);

    // ASSERT
    expect(read).toEqual(blocks);
  });

  it('keeps the wrapped lines of a paragraph and of a list item in one block', () => {
    // ARRANGE
    const text = 'A line that\nwraps.\n\n- An item that\n  wraps too\nand lazily.\n\n  Its second paragraph.\n';
    const blocks = ['A line that wraps.', 'An item that wraps too and lazily. Its second paragraph.'];

    // ACT
    const read = markdownBlocks(text);

    // ASSERT
    expect(read).toEqual(blocks);
  });
});

describe('failure cases', () => {
  it('keeps two sibling items apart, also when they are nested under one parent', () => {
    // ARRANGE
    const text = '- parent\n  - first\n  - second\n';
    const blocks = ['parent', 'parent first', 'parent second'];

    // ACT
    const read = markdownBlocks(text);

    // ASSERT
    expect(read).toEqual(blocks);
  });
});

describe('edge cases', () => {
  it('reads a nested item together with the items it sits under, and quoted or emphasised text as plain', () => {
    // ARRANGE
    const text = '- a\n  - b\n    - **c**\n\n> quoted `d`\n';
    const blocks = ['a', 'a b', 'a b c', 'quoted d'];

    // ACT
    const read = markdownBlocks(text);

    // ASSERT
    expect(read).toEqual(blocks);
  });
});
