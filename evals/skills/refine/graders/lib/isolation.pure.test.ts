import { describe, expect, it } from 'vitest';

import { outsideAllowed } from './isolation.pure.ts';

const ALLOWED = ['.scratch/refine/', '.worktrees/refine-'];

describe('success cases', () => {
  it('lists no path when every changed path sits under an allowed prefix', () => {
    // ARRANGE
    const changed = { '.scratch/refine/s/source.md': 'x', '.worktrees/refine-s/note.md': 'y' };

    // ACT
    const outside = outsideAllowed(changed, ALLOWED);

    // ASSERT
    expect(outside).toEqual([]);
  });
});

describe('failure cases', () => {
  it('lists each changed path outside the allowed prefixes, sorted', () => {
    // ARRANGE
    const changed = { 'docs/a.md': 'a', '.scratch/topic/plan.md': 'edited', '.scratch/refine/s/x.md': 'x' };

    // ACT
    const outside = outsideAllowed(changed, ALLOWED);

    // ASSERT
    expect(outside).toEqual(['.scratch/topic/plan.md', 'docs/a.md']);
  });
});

describe('edge cases', () => {
  it('does not allow a folder whose name only starts like an allowed one', () => {
    // ARRANGE
    const changed = { '.scratch/refinery/x.md': 'x' };

    // ACT
    const outside = outsideAllowed(changed, ALLOWED);

    // ASSERT
    expect(outside).toEqual(['.scratch/refinery/x.md']);
  });
});
