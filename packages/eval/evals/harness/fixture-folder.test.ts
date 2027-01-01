import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { fixtureFolder } from './fixture-folder.ts';

describe('success cases', () => {
  it('resolves a fixture name under the skill folder fixtures/', () => {
    // ARRANGE
    const expected = '/repo/evals/skills/refine/fixtures/saved-profile-expired';

    // ACT
    const folder = fixtureFolder('/repo/evals/skills/refine' as AbsolutePath, 'saved-profile-expired');

    // ASSERT
    expect(folder).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['../secrets', 'a/../../b', '/etc', ''])('refuses %j, which leaves fixtures/', (name) => {
    // ARRANGE
    const refusal = /fixture/;

    // ACT
    const resolve = () => fixtureFolder('/repo/evals/skills/refine' as AbsolutePath, name);

    // ASSERT
    expect(resolve).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('accepts a nested fixture name that stays under fixtures/', () => {
    // ARRANGE
    const expected = '/repo/evals/skills/refine/fixtures/saved/profile';

    // ACT
    const folder = fixtureFolder('/repo/evals/skills/refine' as AbsolutePath, 'saved/profile');

    // ASSERT
    expect(folder).toBe(expected);
  });
});
