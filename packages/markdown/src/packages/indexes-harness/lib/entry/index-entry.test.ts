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
    ['a [link](b.md) inside', 'INDEXES__LINK_BROKEN'],
    ['ends in a backslash \\', 'INDEXES__LINK_BROKEN'],
    ['opens [ only', 'INDEXES__TEXT_BRACKET'],
    ['two\rlines', 'INDEXES__TEXT_LINE_BREAK'],
    ['the <!-- indexes:start --> marker', 'INDEXES__TEXT_MARKER'],
    [true, 'INDEXES__TEXT_UNUSABLE'],
  ])('refuses the title %s', (title, refusal) => {
    // ARRANGE
    const source = sourceWith({ title, name: 'never used instead' });
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', refusals: [{ path: 'a.md', refusal, field: 'title' }] });
  });

  it('refuses a file name that cannot be link text', () => {
    // ARRANGE
    const source = sourceWith({}, 'a]b');
    // ACT
    const actual = indexEntry(source, []);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', refusals: [{ path: 'a]b.md', refusal: 'INDEXES__TEXT_BRACKET' }] });
  });
});

describe('edge cases', () => {
  it('drops the line break that ends a YAML block scalar', () => {
    // ARRANGE
    const source = sourceWith({ title: 'A\n', description: 'One folded paragraph.\n\n', type: 'note\r\n' });
    const line = '- [A](a.md) - One folded paragraph. (type: note)';
    // ACT
    const actual = indexEntry(source, ['type']);
    // ASSERT
    expect(actual).toEqual({ kind: 'entry', line });
  });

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
