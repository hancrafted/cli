import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fixtureFolder } from './fixture-folder.ts';

describe('success cases', () => {
  it('resolves a fixture name under the skill folder fixtures/', () => {
    // ARRANGE
    const expected = '/repo/evals/skills/refine/fixtures/saved-profile-expired';

    // ACT
    const folder = fixtureFolder('/repo/evals/skills/refine', 'saved-profile-expired');

    // ASSERT
    expect(folder).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['../secrets', 'a/../../b', '/etc', ''])('refuses %j, which leaves fixtures/', (name) => {
    // ARRANGE
    const refusal = /fixture/;

    // ACT
    const resolve = () => fixtureFolder('/repo/evals/skills/refine', name);

    // ASSERT
    expect(resolve).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('resolves a relative skill folder, so EVALS_SKILL_DIR need not be absolute', () => {
    // ARRANGE
    const expected = path.resolve('evals/skills/refine/fixtures/saved-profile-expired');

    // ACT
    const folder = fixtureFolder('evals/skills/refine', 'saved-profile-expired');

    // ASSERT
    expect(folder).toBe(expected);
  });
});
