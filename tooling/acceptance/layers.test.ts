import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryFolder } from './hancrafted.ts';
import { treeOf } from './layers.ts';

function folderWith(bytes: readonly number[]): string {
  const folder = temporaryFolder();
  writeFileSync(join(folder, 'file'), Buffer.from(bytes));
  return folder;
}

const LETTER_A = 0x41;
const E_ACUTE_IN_UTF8 = [0xc3, 0xa9];

describe('success cases', () => {
  it('shows the text of a UTF-8 file', () => {
    // ARRANGE
    const folder = folderWith([LETTER_A, ...E_ACUTE_IN_UTF8]);

    // ACT
    const tree = treeOf(folder);

    // ASSERT
    expect(tree).toEqual({ file: 'A\u00e9' });
  });
});

describe('failure cases', () => {
  it('tells two files apart that differ only in a byte that is not UTF-8', () => {
    // ARRANGE
    const [before, after] = [folderWith([LETTER_A, 0xff]), folderWith([LETTER_A, 0xfe])];

    // ACT
    const trees = [treeOf(before), treeOf(after)];

    // ASSERT
    expect(trees).toEqual([{ 'file (not UTF-8)': 'A\u00ff' }, { 'file (not UTF-8)': 'A\u00fe' }]);
  });

  it('shows that a byte was replaced by the character for unknown bytes', () => {
    // ARRANGE
    const [before, after] = [folderWith([0xff]), folderWith([0xef, 0xbf, 0xbd])];

    // ACT
    const trees = [treeOf(before), treeOf(after)];

    // ASSERT
    expect(trees).toEqual([{ 'file (not UTF-8)': '\u00ff' }, { file: '\ufffd' }]);
  });
});

describe('edge cases', () => {
  it('marks a file that is executable and not UTF-8 with both', () => {
    // ARRANGE
    const folder = folderWith([0xff]);
    chmodSync(join(folder, 'file'), 0o755);

    // ACT
    const tree = treeOf(folder);

    // ASSERT
    expect(tree).toEqual({ 'file (executable) (not UTF-8)': '\u00ff' });
  });
});
