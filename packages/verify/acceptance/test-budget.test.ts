import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { projectOnBranch, verify } from './support/stand-in-project.ts';

const TEN_MINUTES = { 'test-duration.txt': '600000' };

describe('success cases', () => {
  it('accepts a slow test when the config allows it that much time', () => {
    // ARRANGE
    const project = projectOnBranch({ testBudgetMilliseconds: 900_000 });
    writeFiles(project.folder, TEN_MINUTES);

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).not.toContain('adds numbers');
  });
});

describe('failure cases', () => {
  it('fails the plan unit and names the test that is over the budget', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, TEN_MINUTES);

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('src/sum.test.ts');
    expect(outcome.stdout).toContain('adds numbers');
  });
});

describe('edge cases', () => {
  it('only warns in the plan all, which a developer runs on a busy machine', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, TEN_MINUTES);

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('adds numbers');
  });
});
