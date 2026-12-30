import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { checksRun, commitAll, configure, projectOnBranch, verify } from './support/stand-in-project.ts';

describe('success cases', () => {
  it('runs the checks for documents and no check for code when only documents changed', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n' });
    commitAll(project, 'documents');

    // ACT
    const outcome = verify(project, 'static');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toContain('docs-check');
    expect(checksRun(project)).not.toContain('tsc');
  });

  it('judges a commit by what is staged and not by what else changed', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n', 'src/sum.ts': 'export {};\n' });
    git(project.folder, 'add', 'docs/guide.md');

    // ACT
    const outcome = verify(project, 'commit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toContain('docs-check');
    expect(checksRun(project)).not.toContain('fast-tests of changed files');
  });

  it.each([
    ['skip', 'only documents changed', { 'docs/guide.md': 'A better guide\n' }],
    ['run', 'code changed too', { 'docs/guide.md': 'A better guide\n', 'src/sum.ts': 'export {};\n' }],
    ['run', 'a document outside docsGlobs changed', { '.archgate/adrs/README.md': 'New decisions\n' }],
  ])('answers --skippable with %s when %s', (answer, _change, files) => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, files);
    commitAll(project, 'change');

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toBe(`${answer}\n`);
    expect(checksRun(project)).toEqual([]);
  });
});

describe('failure cases', () => {
  it('gives no answer to --skippable when it cannot read the config', () => {
    // ARRANGE
    const project = projectOnBranch();
    configure(project, { docsGlobs: 7 });

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
  });
});

describe('edge cases', () => {
  it('answers run when nothing changed since the base branch', () => {
    // ARRANGE
    const project = projectOnBranch();

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.stdout).toBe('run\n');
  });

  it('answers run when there is no base branch to compare with', () => {
    // ARRANGE
    const project = projectOnBranch({ baseBranch: 'absent' });
    writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n' });
    commitAll(project, 'documents');

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.stdout).toBe('run\n');
  });

  it('answers run when a code file moved into a documents folder', () => {
    // ARRANGE
    const project = projectOnBranch();
    git(project.folder, 'mv', 'src/sum.ts', 'docs/sum.md');
    commitAll(project, 'move');

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.stdout).toBe('run\n');
  });

  it('answers run when the plan keeps a check for documents', () => {
    // ARRANGE
    const links = { name: 'links', command: 'true', plans: ['unit'], lane: 'docs' };
    const project = projectOnBranch({ extraChecks: [links] });
    writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n' });
    commitAll(project, 'documents');

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.stdout).toBe('run\n');
  });

  it('does not build before a push when no build input changed', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { 'settings.txt': 'new\n' });
    commitAll(project, 'settings');

    // ACT
    const outcome = verify(project, 'push');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(checksRun(project)).not.toContain('build-check');
  });

  it.each([
    ['the remote', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk']],
    ['the settings of git', ['config', 'init.defaultBranch', 'trunk']],
  ])('compares with the default branch of %s when the config names none', (_source, naming) => {
    // ARRANGE
    const project = projectOnBranch({ baseBranch: undefined });
    git(project.folder, 'update-ref', 'refs/remotes/origin/trunk', 'main');
    git(project.folder, 'branch', '--quiet', '-D', 'main');
    git(project.folder, ...naming);
    writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n' });
    commitAll(project, 'documents');

    // ACT
    const outcome = verify(project, 'unit', '--skippable');

    // ASSERT
    expect(outcome.stdout).toBe('skip\n');
  });
});
