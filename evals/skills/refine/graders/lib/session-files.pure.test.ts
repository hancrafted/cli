import { describe, expect, it } from 'vitest';

import { changedSessionFile } from './session-files.pure.ts';

const SESSION = '.scratch/refine/2026-12-10-sentence-count';

describe('success cases', () => {
  it('finds the changed file whose path ends with the Session-relative name', () => {
    // ARRANGE
    const files = { [`${SESSION}/decisions.md`]: '# Decisions\n', [`${SESSION}/spec.brief.md`]: '# Brief\n' };
    const expected = { path: `${SESSION}/spec.brief.md`, content: '# Brief\n' };

    // ACT
    const found = changedSessionFile(files, 'spec.brief.md');

    // ASSERT
    expect(found).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('finds nothing when no changed file has the name', () => {
    // ARRANGE
    const files = { [`${SESSION}/decisions.md`]: '# Decisions\n' };

    // ACT
    const found = changedSessionFile(files, 'intent.md');

    // ASSERT
    expect(found).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('does not match a longer name that ends with the same text, such as intent.brief.md for brief.md', () => {
    // ARRANGE
    const files = { [`${SESSION}/intent.brief.md`]: '# Brief\n', 'intent.md': 'at the workspace root' };

    // ACT
    const found = [changedSessionFile(files, 'brief.md'), changedSessionFile(files, 'intent.md')];

    // ASSERT
    expect(found).toEqual([undefined, undefined]);
  });
});
