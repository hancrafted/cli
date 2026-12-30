import { describe, expect, it } from 'vitest';
import { REPOSITORY, runHancrafted } from '../../suites/acceptance/support/hancrafted.ts';

const CHECKS = [
  'acceptance-lock',
  'boundaries',
  'lint',
  'docs',
  'check-skills',
  'gen-fallowrc',
  'gen-embedded',
  'gen-grader-kit',
];

describe('success cases', () => {
  it.each(['static', 'push', 'all'])('runs the checks of this repository in the plan %s', (plan) => {
    // ARRANGE
    const cwd = REPOSITORY;

    // ACT
    const outcome = runHancrafted(['verify', plan, '--dry-run'], { cwd });
    const steps = outcome.stdout.split(/[\s,]+/);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(CHECKS.filter((check) => !steps.includes(check))).toEqual([]);
  });
});
