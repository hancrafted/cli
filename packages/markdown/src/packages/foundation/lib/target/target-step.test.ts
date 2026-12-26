import { describe, expect, it } from 'vitest';
import type { HostEntry } from '../platform/node-host.types.ts';
import { targetStep } from './target-step.pure.ts';

const ENTRIES: readonly HostEntry[] = [
  { name: 'docs', kind: 'directory' },
  { name: 'linked', kind: 'symlink' },
  { name: 'INDEX.md', kind: 'file' },
];

describe('success cases', () => {
  it('finds an entry of the wanted kind by its exact name', () => {
    // ARRANGE
    const question = { at: 'docs', name: 'docs', wanted: 'directory' } as const;
    // ACT
    const actual = targetStep(ENTRIES, question);
    // ASSERT
    expect(actual).toEqual({ kind: 'found' });
  });

  it('answers absent for a file nobody made yet', () => {
    // ARRANGE
    const question = { at: 'readme.md', name: 'readme.md', wanted: 'file' } as const;
    // ACT
    const actual = targetStep(ENTRIES, question);
    // ASSERT
    expect(actual).toEqual({ kind: 'absent' });
  });
});

describe('failure cases', () => {
  it.each([
    { name: 'gone', wanted: 'directory', cause: 'the folder a/gone/ does not exist' },
    { name: 'linked', wanted: 'directory', cause: 'a/linked is a symlink, and an index is never written through one' },
    { name: 'INDEX.md', wanted: 'directory', cause: 'a/INDEX.md is not a folder' },
    { name: 'docs', wanted: 'file', cause: 'a/docs is not a file' },
  ] as const)('refuses $name as a $wanted', ({ name, wanted, cause }) => {
    // ARRANGE
    const question = { at: `a/${name}`, name, wanted };
    // ACT
    const actual = targetStep(ENTRIES, question);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', cause });
  });
});

describe('edge cases', () => {
  it('refuses a name that differs only in case, which some filesystems open as the same file', () => {
    // ARRANGE
    const question = { at: 'index.md', name: 'index.md', wanted: 'file' } as const;
    const cause = 'index.md differs only in case from INDEX.md, which exists';
    // ACT
    const actual = targetStep(ENTRIES, question);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', cause });
  });

  it('refuses when the folder above cannot be read', () => {
    // ARRANGE
    const question = { at: 'a/index.md', name: 'index.md', wanted: 'file' } as const;
    // ACT
    const actual = targetStep(undefined, question);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', cause: 'the folder that holds a/index.md cannot be read' });
  });
});
