import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { checksRun, projectOnBranch, verify } from './support/stand-in-project.ts';

describe('success cases', () => {
  it('runs every kind of check in the plan all and exits with 0', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual(
      expect.arrayContaining([
        'archgate',
        'boundaries-check',
        'docs-check',
        'fast-tests',
        'knip',
        'oxfmt',
        'oxlint',
        'tsc',
      ]),
    );
  });

  it.each([
    ['quick', ['fast-tests', 'oxfmt', 'oxlint', 'tsc'], ['slow-tests', 'build-check']],
    ['static', ['archgate', 'docs-check', 'oxfmt', 'oxlint', 'tsc'], ['fast-tests', 'slow-tests']],
    ['unit', ['fast-tests'], ['slow-tests', 'build-check']],
    ['nightly', ['slow-tests', 'fast-tests'], ['build-check']],
    ['build', ['build-check', 'build-tests'], ['fast-tests', 'slow-tests']],
  ])('runs the checks that belong to the plan %s', (plan, expected, foreign) => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, plan);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual(expect.arrayContaining(expected));
    expect(checksRun(project).filter((name) => foreign.includes(name))).toEqual([]);
  });

  it('runs a check of the project only in the plans that the config names', () => {
    // ARRANGE
    const spelling = { name: 'spelling', command: 'sh', args: ['-c', 'echo x >> spelling.txt'], plans: ['static'] };
    const project = projectOnBranch({ extraVerifySteps: [spelling] });

    // ACT
    const named = verify(project, 'static', '--dry-run');
    const other = verify(project, 'unit', '--dry-run');

    // ASSERT
    expect(named.stdout).toContain('spelling');
    expect(other.stdout).not.toContain('spelling');
  });

  it('names the checks of a plan with --dry-run and runs none', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, 'all', '--dry-run');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('typecheck');
    expect(outcome.stdout).toContain('archgate');
    expect(checksRun(project)).toEqual([]);
  });

  it('answers --status without running a check', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, '--status');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('slot pool');
    expect(checksRun(project)).toEqual([]);
  });
});

describe('failure cases', () => {
  it('exits with 1, names the failing check and shows what it printed', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { 'tsc.fails': '' });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('typecheck');
    expect(outcome.stdout).toContain('tsc found a problem');
  });

  it('fails when a check of the project fails, and starts no later phase', () => {
    // ARRANGE
    const refusing = { name: 'refusing', command: 'sh', args: ['-c', 'exit 7'], plans: ['all'], phase: 1 };
    const project = projectOnBranch({ extraVerifySteps: [refusing] });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('refusing');
    expect(checksRun(project)).not.toContain('fast-tests');
  });

  it.each([
    ['an unknown plan', ['deploy']],
    ['an unknown flag', ['all', '--fast']],
    ['two plans', ['all', 'push']],
    ['a hook run of a plan without a hook', ['all', '--from-hook']],
  ])('exits with 2 and runs nothing for %s', (_mistake, args) => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, ...args);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stderr).toContain('usage');
    expect(checksRun(project)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('takes the plan all when no plan is named', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const unnamed = verify(project, '--dry-run');
    const all = verify(project, 'all', '--dry-run');

    // ASSERT
    expect(unnamed.status).toBe(0);
    expect(unnamed.stdout).toContain('typecheck');
    expect(unnamed.stdout).toBe(all.stdout);
  });

  it('prints what a passing check says only when the config asks for it', () => {
    // ARRANGE
    const saying = (name: string, text: string) => ({
      name,
      command: 'sh',
      args: ['-c', `echo ${text}`],
      plans: ['unit'],
    });
    const loud = { ...saying('loud', 'heard-text'), showOutput: true };
    const project = projectOnBranch({ extraVerifySteps: [loud, saying('quiet', 'hidden-text')] });

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('heard-text');
    expect(outcome.stdout).not.toContain('hidden-text');
  });
});
