import { describe, expect, it } from 'vitest';
import { runHancrafted, temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

describe('success cases', () => {
  it('prints the version and exits with 0', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(['version'], { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringMatching(/^\S+\n$/), stderr: '' });
  });
});

describe('failure cases', () => {
  it('names an unknown command', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(['no-such-command'], { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringContaining('no-such-command') });
  });
});

describe('edge cases', () => {
  it('prints the same version for the flag', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcomes = [runHancrafted(['version'], { cwd }), runHancrafted(['--version'], { cwd })];

    // ASSERT
    expect(outcomes[1]).toEqual(outcomes[0]);
  });
});
