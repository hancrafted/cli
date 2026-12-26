import { describe, expect, it } from 'vitest';
import type { EntrySource } from './entry.types.ts';
import { indexEntry } from './index-entry.pure.ts';

function sourceWith(data: Record<string, unknown>, name = 'a'): EntrySource {
  return { path: `${name}.md`, fallbackText: name, target: `${name}.md`, frontmatter: { kind: 'mapping', data } };
}

describe('success cases', () => {
  it('copies title, description and the asked fields in the asked order', () => {
    // ARRANGE
    const source = sourceWith({ type: 'adr', status: 'open', title: 'A', description: 'Says a.' });
    const line = '- [A](a.md) - Says a. (status: open, type: adr)';
    // ACT
    const actual = indexEntry(source, ['status', 'missing', 'type']);
    // ASSERT
    expect(actual).toEqual({ kind: 'entry', line });
  });

  it.each([
    ['balanced [brackets]', '- [balanced [brackets]](a.md)'],
    [String.raw`an escaped \] bracket`, String.raw`- [an escaped \] bracket](a.md)`],
    ['`code` & <b>', '- [`code` & <b>](a.md)'],
  ])('copies the title %s word for word', (title, line) => {
    // ARRANGE
    const source = sourceWith({ title });
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'entry', line });
  });
});

describe('failure cases', () => {
  it.each([
    ['a [link](b.md) inside', 'its link text "a [link](b.md) inside" breaks the link'],
    ['ends in a backslash \\', 'its link text "ends in a backslash \\" breaks the link'],
    ['opens [ only', 'its title holds an unbalanced bracket'],
    ['two\rlines', 'its title holds a line break'],
    ['the <!-- indexes:start --> marker', 'its title holds an index marker'],
    [true, 'its title is not text; put it in quotes'],
  ])('refuses the title %s', (title, cause) => {
    // ARRANGE
    const source = sourceWith({ title, name: 'never used instead' });
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', causes: [cause] });
  });

  it('refuses a file name that cannot be link text', () => {
    // ARRANGE
    const source = sourceWith({}, 'a]b');
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', causes: ['its name on disk holds an unbalanced bracket'] });
  });
});

describe('edge cases', () => {
  it('treats an empty value as no value', () => {
    // ARRANGE
    const source = sourceWith({ title: '', name: null, description: ' ', type: '' });
    // ACT
    const actual = indexEntry(source, ['type']);
    // ASSERT
    expect(actual).toEqual({ kind: 'entry', line: '- [a](a.md)' });
  });

  it('encodes what would end or change a link target, and nothing else', () => {
    // ARRANGE
    const source = sourceWith({ title: 'T' }, 'über_a (1) 50%#?');
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'entry', line: '- [T](über_a%20%281%29%2050%25%23%3F.md)' });
  });
});
