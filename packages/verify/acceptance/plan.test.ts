import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { checksRun, commitAll, projectOnBranch, verify } from './support/stand-in-project.ts';

const STATIC_CHECKS = ['archgate check every-adr', 'boundaries-check', 'docs-check', 'knip', 'oxfmt', 'oxlint', 'tsc'];

describe('success cases', () => {
  it.each([
    ['quick', ['fast-tests of changed files', 'oxfmt', 'oxlint', 'tsc'], ['slow-tests', 'build-check']],
    ['all', [...STATIC_CHECKS, 'fast-tests'], ['slow-tests', 'build-check']],
    ['static', STATIC_CHECKS, ['fast-tests', 'slow-tests']],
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

  it('runs every check of a push, and the slow tests of what changed since the base branch', () => {
    // ARRANGE
    const project = projectOnBranch();
    const base = git(project.folder, 'rev-parse', 'main');
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n' });
    commitAll(project, 'code');
    const expected = [...STATIC_CHECKS, 'fast-tests', `slow-tests since ${base}`, 'build-check', 'build-tests'];

    // ACT
    const outcome = verify(project, 'push');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual(expect.arrayContaining(expected));
  });

  it('runs every check of a commit, on what the commit changes', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n' });
    git(project.folder, 'add', 'src/sum.ts');
    const expected = ['archgate check changed-adrs', 'docs-check', 'fast-tests of changed files', 'lint-staged', 'tsc'];

    // ACT
    const outcome = verify(project, 'commit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual(expect.arrayContaining(expected));
  });

  it('prints the usage and runs nothing with --help', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, 'push', '--help');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('usage');
    expect(checksRun(project)).toEqual([]);
  });

  it('runs a check of the project only in the plans that the config names', () => {
    // ARRANGE
    const spelling = { name: 'spelling', command: 'sh', args: ['-c', 'echo x >> spelling.txt'], plans: ['static'] };
    const project = projectOnBranch({ extraChecks: [spelling] });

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
    expect(outcome.stdout).toContain('tsc gave up');
  });

  it('fails when a check of the project fails, and starts no later phase', () => {
    // ARRANGE
    const refusing = { name: 'refusing', command: 'sh', args: ['-c', 'exit 7'], plans: ['all'], phase: 1 };
    const project = projectOnBranch({ extraChecks: [refusing] });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('refusing');
    expect(checksRun(project)).not.toContain('fast-tests');
  });

  it.each([
    ['is killed', { command: 'sh', args: ['-c', 'kill -9 $$'] }],
    ['cannot start', { command: 'no-such-tool' }],
  ])('fails and names a check that %s', (_how, step) => {
    // ARRANGE
    const project = projectOnBranch({ extraChecks: [{ name: 'stopped', plans: ['unit'], ...step }] });

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toContain('stopped');
  });

  it.each([['fast-tests'], ['slow-tests'], ['build-check'], ['build-tests'], ['archgate'], ['oxlint']])(
    'fails a push when %s finds a problem',
    (check) => {
      // ARRANGE
      const project = projectOnBranch();
      writeFiles(project.folder, { 'src/sum.ts': 'export {};\n', [`${check}.fails`]: '' });
      commitAll(project, 'code');

      // ACT
      const outcome = verify(project, 'push');

      // ASSERT
      expect(outcome.status).toBe(1);
      expect(outcome.stdout).toContain(`${check} found a problem`);
    },
  );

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
    const project = projectOnBranch({ extraChecks: [loud, saying('quiet', 'hidden-text')] });

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('heard-text');
    expect(outcome.stdout).not.toContain('hidden-text');
  });

  it('runs all slow tests before a push when there is no base branch to compare with', () => {
    // ARRANGE
    const project = projectOnBranch({ baseBranch: 'absent' });

    // ACT
    const outcome = verify(project, 'push');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toContain('slow-tests');
  });
});
